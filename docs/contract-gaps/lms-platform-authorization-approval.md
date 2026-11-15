# LMS platform authorization: approval manifest for the Phase 1 contract-gap batch

**Status:** Pending approval. Nothing in this batch is approved.
**Date prepared:** 2026-10-21
**Workstream:** lms, Phase 1, plan 01-02 (D-21's platform record for Phase 1)
**Decision record:** `.planning/workstreams/lms/phases/01-platform-authorization-and-the-go-no-go-gate/01-CONTEXT.md` (P1-02, P1-03, P1-04, P1-12, P1-13, P1-14, P1-20, P1-22, P1-23, P1-27); `docs/migration/lms/MIGRATION-BRIEF.md` (D-02 to D-06, D-21, D-28, D-30); `docs/adr/0007-app-scoped-grants-and-grant-cache.md` (Proposed)
**Evidence revision:** `fff4131fad29a0d095dc80bb6f5f06c3b5aca19b` (the code, schemas, catalogues, JDL and specification were inventoried at this revision)

## What this manifest is

This is the single approval checkpoint for every shared content-type, configuration and contract change in LMS Phase 1. P1-03 and P1-12 require the complete batch to be approved **before** any schema, JDL, specification, catalogue or shared configuration edit. Plans 01-03 to 01-11 check this manifest before every task.

- **GO is not contract approval.** Operator vanbui recorded `Decision: GO` on 2026-10-21 in `docs/performance/lms-go-no-go.md` (measured revision `d50b7dd39a476e0000e327e5b9d820fcdca5cc8f`, evidence digest `96e0d30f5f75541ccffa8e6327b000d6a52b203ec21c546e84813639cc9e8e83`) on four conditions. That decision unlocked the writing of this batch only. Condition 4 (a green Step 0 CSRM E2E baseline on a quiet, awake host) separately gates every plan that changes shared backend code (01-03 onward).
- **Whole batch only.** The decision below approves or holds all records together. Partial approval is not available and unlocks nothing downstream.
- **Digest-bound.** Approval binds to the exact committed content of every record listed below. Any later change to a record changes its digest and invalidates the approval: 01-03 onward stops until the changed batch is re-reviewed and re-approved here.
- The 01-01 benchmark harness stays disposable. It introduces no production contract exception.

## Records in the batch

Digest = SHA-256 of the file's committed content, reproducible with `git show <revision>:<path> | sha256sum`. Line-ending conversion in a working tree does not affect it.

| #   | Record                                                     | SHA-256 (committed content)                                        | Affected workstreams                                   | Implementation plan(s)                                        |
| --- | ---------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------ | ------------------------------------------------------------- |
| 1   | `docs/contract-gaps/lms-role-application.md`               | `22248a0a3f028dc626650c4fbb6d16166768948271b18ffa9ce42655e3ef3f92` | lms (owner), csrm, iam                                 | 01-05 (schema, catalogue, seed, invariants), 01-06 (consumer) |
| 2   | `docs/contract-gaps/lms-role-birthright.md`                | `560303e95dffe0e25251fd9ce07e36abc111bee640238f0f2c84b60353dd6651` | lms (owner), csrm, iam                                 | 01-05, 01-06, 01-08                                           |
| 3   | `docs/contract-gaps/lms-one-birthright-per-application.md` | `a06599c1faaf477c3e587bbdc0c114a7a1553a3059efe10a9b1bab342f4e7072` | lms (owner), csrm, iam                                 | 01-05                                                         |
| 4   | `docs/contract-gaps/lms-requestor-migration.md`            | `2cb913079dca9e765e59a2a0064618f2fa0a0591be4c53617d935af45dc7d989` | csrm, iam, lms                                         | 01-05                                                         |
| 5   | `docs/contract-gaps/lms-grants-generation.md`              | `7ccde9562d7777543bbd9c83b2378f76acb0c63a311b39abf4a9e30b6d9b1a1d` | lms (owner), csrm, iam (write boundary owner)          | 01-05 (schema), 01-07 (bump, admission, cache)                |
| 6   | `docs/contract-gaps/lms-effective-access.md`               | `f02da85d939edfea53730ceb8c2a4b98906d6d8c790586bcaf1b5224e9aad5a0` | csrm (caller), lms (caller), iam (refused application) | 01-10                                                         |
| 7   | `docs/contract-gaps/lms-token-audiences.md`                | `bc884aecb26e9b254ccadd6ec3a161c90e2aa40279af21fa6fef4d651ca417b1` | csrm, lms, iam (verifier callers)                      | 01-09 (01-08 for the development binding)                     |
| 8   | `docs/contract-gaps/lms-application-slugs.md`              | `4472b09c5f78fd4cdebe40c3d66d5589becdc7be1d817cd5b5a81e46e95221fe` | csrm, iam, lms                                         | 01-05 (before any app-scoped filter in 01-06)                 |
| 9   | `docs/contract-gaps/lms-application-flags.md`              | `5632b0c4f61300e6a88cec9666f861b5d3f627b80c173264aa26dafa20e372b4` | csrm, lms, iam (unaffected, registry only)             | 01-04                                                         |
| 10  | `docs/contract-gaps/lms-route-policy-inventory.md`         | `e4579f353999c02b607eff51955f97569a761286afa1557cf5701927c317d741` | csrm (oracle owner), lms, iam (unaffected)             | 01-08, 01-10 (access route row)                               |

Records 1–8 are the eight proposals planned in 01-02. Records 9 and 10 joined the batch because 01-02's inventory found shared deltas that would otherwise reach implementation unapproved: shared enablement configuration in plan 01-04, and the served-operations inventory plus the authorization matrix's source-coupled inputs in plan 01-08.

## Inventory performed

Inventoried at the evidence revision before declaring the batch complete:

- **Role, Application, Function, FunctionApi, IdamBoxUser schemas** (`apps/backend/src/api/*/content-types/*/schema.json`): records 1, 2, 3, 5. Application slug uniqueness: record 8.
- **Identity writes and source-service protection** (`apps/backend/src/iam/identity/register-identity-writes.ts`, `user-lock.ts`, `database-invariants.ts`, `source-principal.ts`, `write-context.ts`, `apps/backend/src/iam/scim/source-context.ts`): records 1, 3, 5, 8.
- **Token configuration and verification** (`apps/backend/src/keycloak/token-verification-config.ts`, `access-token-verifier.ts`, `apps/backend/src/middlewares/csrm-keycloak-identity.ts`, `csrm-development-identity.ts`, `docker/keycloak/import/idambox-realm.json`, `docker/midpoint/e2e/journey-access.mjs`): record 7.
- **Catalogue seeds** (`apps/backend/src/bootstrap/seed-csrm-data.ts`, `seed-core-data.ts`, both CSRM catalogue copies, the LMS draft catalogue): records 1, 2, 4, 8.
- **Effective access** (`apps/backend/src/api/csrm-current-user/*`, `docs/references/served-operations.json`, `apps/csrm/src/features/access/access-service.ts`): records 6, 10.
- **Application flags** (`apps/backend/src/csrm/config.ts`, `apps/backend/src/policies/csrm-app-enabled.ts`, configuration documentation and harnesses): record 9.
- **Policy and oracle coupling** (`apps/backend/src/policies/csrm-authorization.ts`, `apps/backend/tests/authorization-matrix.integration.test.ts`, `apps/backend/tests/served-operations.integration.test.ts`): record 10.
- **JDL** (`docs/references/idambox-datamodel.jdl`): Role (records 1, 2) and IdamBoxUser (record 5). Pre-existing drift (the IAM attributes absent from the JDL) is noted in record 5 and is not resolved by this batch.
- **Specification and generated types** (`docs/references/specification.json`, `apps/backend/types/generated/contentTypes.d.ts`, `apps/csrm/src/lib/api/generated/schema.d.ts`): records 1, 2, 3, 5, 6.

Baseline digests of the shared files at the evidence revision, so implementation can detect drift before it edits them (`git show fff4131f:<path> | sha256sum`):

| File                                                                                               | SHA-256                                                            |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `docs/references/idambox-datamodel.jdl`                                                            | `c79900653d23ea579aa0a0f5262e5b7dc08595824a2a55a850ad2b48ad1f99e5` |
| `docs/references/specification.json`                                                               | `6dde3a8fef0eae8db34fddc32d9a731acaf8073dcb906439ba5fc741425f3228` |
| `docs/references/idambox-csrm-role-function-api-catalogue.json` (and its identical bootstrap copy) | `ab590a4029b58849385c9f0d2fc5279db957900eafec2dce1e6610f9b4ab1076` |
| `docs/migration/lms/idambox-lms-role-function-api-catalogue.draft.json`                            | `b45e111882a977e2a2ef075ea85301ad7457a8b7a787e95d36c57df546475889` |
| `apps/backend/src/api/role/content-types/role/schema.json`                                         | `cccd23b52466c0a1a7a9c57b7a326e7ec0d12b806eed4dea917ee1fd38d22612` |
| `apps/backend/src/api/idambox-user/content-types/idambox-user/schema.json`                         | `a187f7ddd98c3d18217ce9644d5e90a69dbde7e740ef9b8b83edfacb73e38acf` |
| `apps/backend/src/api/application/content-types/application/schema.json`                           | `30c3fd19c05aa98be80c344811702bac714e55517d947ec45e28ae81106a372b` |
| `apps/backend/src/keycloak/token-verification-config.ts`                                           | `c274b8603a25128f75a86d4fe471f503e4172a669d43e54dd15e49970c834de4` |
| `docker/keycloak/import/idambox-realm.json`                                                        | `6a4cac293835defb8a514a01ba3bdac7c37622efbcf709a8d47b9cb2988fe4fb` |
| `apps/backend/types/generated/contentTypes.d.ts`                                                   | `53c3fa46e212aef5f920a0b409b16053a2d1a8f71fbe9457a6aa7bf95f7823ce` |
| `apps/csrm/src/lib/api/generated/schema.d.ts`                                                      | `de23a05b833443ae2c8a0c7f892e1409a93cb765523d8dad2684226ec3d31ae1` |

If any of these files changes before its implementation plan runs (for example a `csrm` or `iam` backend change merged in the meantime), that plan re-checks the affected record against the new content. If the record no longer holds, it is updated and the batch is re-approved.

## Cross-record order of application

Within the first release that carries 01-05, one boot runs:

1. Strapi schema sync adds `Role.application` (link table), `Role.birthright`, `Role.birthrightApplicationKey` and `IdamBoxUser.grantsGeneration`. All are additive.
2. `register()`: the identity write middleware and the role invariants run inside one transaction per write.
3. `bootstrap()`: the existing IAM invariants → **canonical slug migration** (record 8) → database invariants (slug uniqueness, birthright key uniqueness, role-application link uniqueness, key consistency; records 3 and 8) → **role ownership migration**, including Requestor birthright and `birthright` NULL → false (record 4) → `grantsGeneration` NULL backfill and assertion (record 5) → seeds → workers → routes.

Plan order: 01-04 (flags, record 9) → 01-05 (records 1–5 and 8) → 01-06 (app-scoped loader) → 01-07 (bump, admission, cache; record 5) → 01-08 (policy split; record 10) → 01-09 (audiences; record 7) → 01-10 (effective access; record 6) → 01-11 (remeasure, ADR 0007 acceptance).

## Implementation plan coverage to fix before execution

The records name files that the current plans' `files_modified` lists do not include. Approval of this batch does not, by itself, authorize a plan to edit files outside its own list. The planner revises these plans (`/gsd-plan-phase`) before each runs, so every file a record requires is in scope:

| Plan  | Files required by the records but absent from the plan                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 01-04 | `apps/backend/src/csrm/config.ts`; `apps/backend/.env.example`; `apps/backend/README.md`; `docs/configuration/configuration.md` (record 9)                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 01-05 | Both CSRM catalogue copies (records 1, 2); `apps/backend/src/bootstrap/seed-core-data.ts`, `apps/backend/src/bootstrap/migrate-application-slugs.ts`, `apps/backend/src/platform/application-slugs.ts` (record 8); `apps/backend/src/iam/identity/register-identity-writes.ts`, `source-principal.ts`, `write-context.ts`, `apps/backend/src/iam/scim/source-context.ts` (records 1, 8); the IAM, Keycloak-provisioning and served-operations tests and helpers that create or assert `idambox-iam`/`idambox-csrm` Application slugs (record 8, full list there); a PostgreSQL concurrency gate for record 3 |
| 01-07 | `docs/adr/0002-keycloak-provisioning-blocks-the-user-write.md` amendment note (record 5)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 01-08 | `apps/backend/src/middlewares/csrm-development-identity.ts` (records 7, 10). Under record 10 option A, the CSRM route files stay unchanged.                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 01-09 | `apps/backend/src/middlewares/csrm-development-identity.ts` if not already done in 01-08; `apps/backend/.env.example`; `apps/backend/README.md`; `docs/configuration/configuration.md`; `docker/README.md`; `docs/adr/0004-strapi-verifies-keycloak-access-tokens.md` (record 7)                                                                                                                                                                                                                                                                                                                             |
| 01-10 | `docs/references/served-operations.json` (one row) and `apps/backend/src/policies/idambox-app-enabled.ts` (`"requested"` value) (records 6, 10)                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

## Points that go beyond the brief, for the operator to check

1. `Role.birthrightApplicationKey`: a private, server-derived, unique field plus its index, beyond D-03's two Role fields (record 3).
2. Role writes may not mix Functions of several Applications, and the IAM service role must be owned by `iam` (record 1).
3. The `iam` application may never have a birthright Role (record 2).
4. An Application referenced by a Role cannot be deleted (records 1, 3).
5. Canonical slug migration `idambox-csrm` → `csrm`, `idambox-iam` → `iam`, `idambox-lms` → `lms`, with code changes in four IAM files and a database unique index on Application slug (record 8). During a rolling deployment, previous-release nodes refuse SCIM until drained.
6. Ownership migration: a role absent from both catalogues takes its owner from its Functions' persisted Application when there is exactly one, and every other ambiguity blocks the whole migration and the boot (record 4).
7. `grantsGeneration` bumps only on active → inactive. Admission reads authoritative state on every protected request, cache hits included; that read is counted as real warm-path cost (record 5).
8. `/api/v1/me/access` stays the only public URL. `application` defaults to `csrm`, even for an LMS token, so the LMS web must always send `application=lms`. The LMS catalogue's Current User Access URL is corrected to `GET:/api/v1/me/access` when it moves in Phase 3 (record 6).
9. The development identity bridge binds to `csrm`; LMS local development without Keycloak needs a later record (records 6, 7, 10).
10. `x-csrm-identity-token` stays the header for both applications (ADR 0004 transport unchanged, record 7).
11. Two records joined the batch after inventory: application flags (record 9) and route policy and inventory (record 10, option A).

## Decision

Only the operator edits the fields below. A planning run, an unattended run, a passing test or the GO decision cannot fill them (P1-04). Record either **APPROVE** (the whole batch, exactly at the reviewed revision) or **HOLD**.

```
Decision: APPROVE
- Operator: vanbui
- Decision date: 2026-10-21
- Reviewed revision (commit containing this manifest and all ten records): d523e97455545a2dcd64ed6b5eb23ab9d7b2540f
- Record digests confirmed against that revision (all ten, as tabled above): 10/10 match
- Approved scope: The whole Phase 1 batch, records 1–10 exactly as tabled above, including the points beyond the brief listed in this manifest (items 1–11).
- Conditions or exclusions: Plans 01-04, 01-05, 01-07, 01-08, 01-09 and 01-10 are revised with /gsd-plan-phase so their file lists cover every file in the coverage table before they run. GO condition 4 (a green Step 0 CSRM E2E baseline on a quiet, awake host) still gates 01-03 onward.
```

To confirm the digests at a revision `REV`:

```
for f in lms-role-application lms-role-birthright lms-one-birthright-per-application lms-requestor-migration lms-grants-generation lms-effective-access lms-token-audiences lms-application-slugs lms-application-flags lms-route-policy-inventory; do git show REV:docs/contract-gaps/$f.md | sha256sum; done
```

**Effects:**

- **APPROVE** unlocks schema, JDL, specification, catalogue and shared configuration work in 01-04 onward, exactly as the records state, still subject to GO condition 4 and to each plan's own checks. Before every such edit, the implementing plan recomputes the ten digests and compares them with this table.
- **HOLD** keeps 01-03 onward blocked. Requested changes are made to the records, this table's digests are refreshed, and the batch returns to this checkpoint.
- Any change to any record after approval invalidates the approval and stops 01-03 onward until re-approval.
