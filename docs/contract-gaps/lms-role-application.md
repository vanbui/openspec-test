# LMS platform authorization: Role.application

**Status:** Pending approval (whole-batch checkpoint, see `docs/contract-gaps/lms-platform-authorization-approval.md`)
**Date:** 2026-10-21
**Workstream:** lms, Phase 1 (prepared in plan 01-02; implemented in plan 01-05, consumed by 01-06)
**Decision record:** `.planning/workstreams/lms/phases/01-platform-authorization-and-the-go-no-go-gate/01-CONTEXT.md` (P1-03, P1-12, P1-13, P1-14, P1-18); `docs/migration/lms/MIGRATION-BRIEF.md` (D-03, D-04); `docs/adr/0007-app-scoped-grants-and-grant-cache.md` (decision 2)
**Evidence revision:** `fff4131fad29a0d095dc80bb6f5f06c3b5aca19b` (every "current evidence" statement below was read at this revision)

## Gap and domain check

The authoritative JDL (`docs/references/idambox-datamodel.jdl`) defines `Role { name String required unique, description TextBlob }` and the authorization path `IdamBoxUser -> Role -> Function -> Application`. A Role has no owning Application; only `Function{application required}` names one. D-03 and ADR 0007 require each Role to belong to one Application so that grants can be loaded per application and each application can have its own birthright role.

This record extends the existing `Role` entity. It does not introduce a competing grant, permission or application-membership entity, and it keeps the JDL names `Role`, `Application`, `Function` and `FunctionApi`.

## Affected workstreams

- **lms** (owner of the change): needs Role ownership for app-scoped loading (01-06) and for the Student and Tutor roles seeded in Phase 3.
- **csrm** (reader): every CSRM grant flows through `Role`. The three CSRM roles (Requestor, Security Analyst, Security Analyst Agent) become owned by `csrm`; their Functions, FunctionAPIs and members are unchanged. The authorization matrix (`apps/backend/tests/authorization-matrix.integration.test.ts`) is the regression oracle.
- **iam** (reader and dependency): the Identity Provisioning role, its one Function and the registered source service identities depend on Role. The role becomes owned by `iam`. The IAM write boundary (`apps/backend/src/iam/identity/register-identity-writes.ts`) already serializes every Role, Function and Application write and must keep doing so.
- No other workstream is registered in `.planning/PROJECT.md`. Recheck the registry before implementation and add any new reader to this record (which reopens approval).

## Current evidence

| Evidence | Consequence |
| --- | --- |
| `apps/backend/src/api/role/content-types/role/schema.json`: collection `idambox_roles`, attributes `name` (required, unique), `description`, `functions` (manyToMany, inversedBy `roles`), `idamboxUsers` (manyToMany, mappedBy `roles`) | No owner; the attribute is new. |
| `apps/backend/src/api/function/content-types/function/schema.json`: `application` manyToOne to `api::application.application`, required, inversedBy `functions` | Function ownership already exists and is the cross-check for role ownership. |
| `apps/backend/src/api/role/routes/role.ts`: `createCoreRouter(..., { only: [] })` | No public Role API. Writes come from seeds, Content Manager and internal code only. |
| `apps/backend/src/bootstrap/seed-csrm-data.ts` `seedCapabilityCatalogue`: matches roles by unique `name`, sets `description` and `functions` from the catalogue | The seed is the only programmatic Role writer and must also set the owner. |
| Both catalogue copies (`docs/references/idambox-csrm-role-function-api-catalogue.json` and `apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json`, byte-identical) have role entries with `id`, `name`, `description`, `functionIds` only | Ownership is not yet recorded in the catalogue. Today the seed derives the IAM partition from `function.identity_provisioning.api` alone. |
| `docs/migration/lms/idambox-lms-role-function-api-catalogue.draft.json` already gives each role `"application": "lms"` and `"birthright"`, with `relationshipModel.RoleToApplication: "many-to-one (proposed, D-03)"` | The CSRM catalogue should use the same shape. |
| `apps/backend/src/iam/identity/register-identity-writes.ts` wraps every Role/Function/Application write in `withIdentityUserLock` and re-validates every registered source service identity | The ownership invariant must run inside this existing transaction, not in a separate hook. |

## Proposed delta

### Schema (`api::role.role`)

| Field | Strapi type | Constraints and meaning |
| --- | --- | --- |
| `application` | relation, manyToOne to `api::application.application` | One-way (no inverse attribute added to Application, so the Application schema is unchanged). `required: true`, as on `Function.application`. The owning Application of the Role. |

Strapi stores this relation in a link table. Its physical name and columns are discovered from `strapi.db.metadata` at runtime, as `apps/backend/src/iam/identity/database-invariants.ts` does. No identifier is hard-coded.

### Server-side invariants (always-on Document Service middleware, inside the existing identity transaction)

1. After any Role create or update, the Role has exactly one Application. Whether the pinned Strapi 5.51 enforces `required` on a relation of a non-draft collection is not assumed; the middleware enforces it, and plan 01-05 records what the runtime does on its own.
2. Every Function linked to a Role belongs to the Role's Application. A Role create/update that would link a Function of another Application is refused, and so is a Function update that would move a Function linked to a Role into another Application. This keeps ownership meaningful: under app-scoped loading a mixed role would otherwise silently grant nothing in one of its applications. The loader still filters Functions by `application.slug` as a second layer (P1-18).
3. Changing a Role's Application is allowed only when invariant 2 still holds and the birthright rules (`lms-one-birthright-per-application.md`) pass.
4. An Application referenced by any Role cannot be deleted. Application `documentId`s are never rewritten.
5. A link table holding more than one Application row for a Role fails the boot. Plan 01-05 verifies whether Strapi creates a unique index on the role join column for a manyToOne link table. If it does not, the invariant adds a single-column unique index, as the IAM precedent does for one-to-one link tables.

Stable refusal codes: `IDAMBOX_ROLE_APPLICATION_REQUIRED`, `IDAMBOX_ROLE_APPLICATION_MISMATCH`, `IDAMBOX_APPLICATION_IN_USE`. Messages never echo submitted values.

### Catalogue (shared role-function catalogue, both copies kept byte-identical)

- Each role entry gains `"application"` (canonical slug, see `lms-application-slugs.md`) and `"birthright"` (see `lms-role-birthright.md`): `role.security_analyst` → `csrm`, false; `role.security_analyst_agent` → `csrm`, false; `role.requestor` → `csrm`, true; `role.identity_provisioning` → `iam`, false.
- `metadata.relationshipModel` gains `"RoleToApplication": "many-to-one"`.
- Role ids, Function ids, FunctionAPI ids, names, URLs and every `functionIds`/`roleIds` list stay exactly as they are.

### Seed

`seedCapabilityCatalogue` sets `application` (and `birthright`) from the catalogue entry when it creates a Role. When the Role already exists it verifies the stored owner. It never reassigns an existing Role to a different Application: a disagreement throws `CATALOGUE_ROLE_APPLICATION_CONFLICT` and leaves the decision to the migration record.

### JDL (`docs/references/idambox-datamodel.jdl`)

Add `Role{application required} to Application` to the existing `relationship ManyToOne` block. Update the header comment so the authorization path also reads `Role -> Application (owner)`. The `Role` entity's own fields change only as `lms-role-birthright.md` states.

### Generated types

`apps/backend/types/generated/contentTypes.d.ts` gains `application: Schema.Attribute.Relation<'manyToOne', 'api::application.application'>` (required) on `ApiRoleRole`, regenerated by Strapi rather than edited by hand. The CSRM web contract (`apps/csrm/src/lib/api/generated/schema.d.ts`) is unaffected because no API exposes Role.

## Defaults and backfill

There is no default. Existing Role rows have no Application until the ownership migration (`lms-requestor-migration.md`) assigns one in the same boot, before seeds, workers or routes run. The boot refuses to continue if any Role is still unowned once that migration finishes.

## Migration order

The whole-batch order is in the approval manifest. This change sits at: schema sync adds the link table → canonical slug migration → database invariants verified/created → role ownership migration → seeds.

## Compatibility

- CSRM grants are unchanged. The three CSRM roles keep their `documentId`, numeric id, Functions and members, and are owned by `csrm`.
- Identity Provisioning keeps its single Function and its only members, the registered source service identities. It is owned by `iam`. The source-principal checks (`source-principal.ts`, `write-context.ts`, `iam/scim/source-context.ts`) additionally require `role.application.slug === "iam"` and `birthright === false`, so a service grant can never be re-homed into a human application.
- `Role.name` stays globally unique, so two applications cannot both have a role called "Requestor". The LMS names Student and Tutor do not collide with any existing name.
- There is still no public Role route. Content Manager editing goes through the same middleware.

## Failure and rollback

- The schema change is additive. The previous release ignores the extra link table, so rolling back the code leaves the data valid and readable. Do not drop the link table on rollback; a later re-deploy reuses the stored owners.
- An invariant failure refuses that write with a stable code, and the transaction rolls back as a whole. Boot-time invariant failures stop the boot before seeds or routes.

## Required verification after approval

- Real Strapi on disposable SQLite and disposable PostgreSQL: create/update with and without an Application; a mixed Function link refused on Role and on Function writes; reassignment refused when Functions mismatch; deletion of an Application in use refused; Content Manager-shaped relation payloads (`connect`/`disconnect`/`set`) handled.
- Seed restart is idempotent, and a conflicting stored owner makes the seed throw rather than reassign.
- Both catalogue copies stay byte-identical, and the role ids, Function ids and URLs are unchanged (`apps/backend/tests/contract-catalogue.integration.test.ts`, `catalogue-reseed.integration.test.ts`).
- `pnpm --dir apps/backend test`, including the unchanged authorization matrix and every `iam-*` test.

## Exact affected files

- `apps/backend/src/api/role/content-types/role/schema.json`
- `apps/backend/types/generated/contentTypes.d.ts` (regenerated)
- `docs/references/idambox-datamodel.jdl`
- `docs/references/idambox-csrm-role-function-api-catalogue.json` and `apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json`
- `apps/backend/src/bootstrap/seed-csrm-data.ts`
- `apps/backend/src/platform/register-role-invariants.ts` (new)
- `apps/backend/src/iam/identity/register-identity-writes.ts` (ordering with the role invariants inside the one transaction)
- `apps/backend/src/iam/identity/source-principal.ts`, `apps/backend/src/iam/identity/write-context.ts`, `apps/backend/src/iam/scim/source-context.ts` (owner check)
- `apps/backend/src/index.ts`
- `apps/backend/tests/lms-role-migration.integration.test.ts` (new); catalogue tests updated only for the two new role keys
- `docs/adr/0007-app-scoped-grants-and-grant-cache.md` (implementation notes)

## For the operator

Invariant 2 (no mixed-application Role) and the owner check on the IAM service role go beyond the brief's wording. Both refuse configurations that would otherwise silently fail under app-scoped loading.
