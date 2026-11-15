# LMS platform authorization: Role.birthright

**Status:** Pending approval (whole-batch checkpoint, see `docs/contract-gaps/lms-platform-authorization-approval.md`)
**Date:** 2026-10-21
**Workstream:** lms, Phase 1 (prepared in plan 01-02; implemented in plan 01-05, consumed by 01-06 and 01-08)
**Decision record:** `01-CONTEXT.md` P1-03, P1-12, P1-13, P1-14, P1-18; `docs/migration/lms/MIGRATION-BRIEF.md` D-03, D-04; ADR 0007 decision 2; `AGENTS.md` ("Requestor is an implicit birthright role; Security Analyst is explicit")
**Evidence revision:** `fff4131fad29a0d095dc80bb6f5f06c3b5aca19b`

## Gap and domain check

`CONTEXT.md` and `AGENTS.md` describe Requestor as an implicit birthright role, but neither the JDL nor the Strapi schema records this. The policy finds the Requestor role by its hard-coded name (`REQUESTOR_ROLE_NAME = "Requestor"` in `apps/backend/src/policies/csrm-authorization.ts`) and grants it to every active human caller. A second application cannot have its own birthright role (Student for `lms`) without a persisted flag. This record adds that flag to the existing `Role` entity. It introduces no new entity and does not rename Requestor.

## Affected workstreams

- **lms** (owner of the change): Student is the `lms` birthright role (Phase 3 seed, D-15/D-16). App-scoped loading (01-06) selects "that application's birthright role" by this flag.
- **csrm** (reader): Requestor becomes `birthright: true`, owned by `csrm`. Every active human user, and the analyst automation identity, keeps the Requestor grants it has today. The authorization matrix stays unchanged.
- **iam** (dependency): registered source service identities stay excluded from every birthright grant (`isRegisteredSourceServiceUser`, IAM record `docs/contract-gaps/iam-identity-model-and-leaver-sync.md` departure 4). The `iam` application gets no birthright role (see invariant 3).

## Current evidence

| Evidence | Consequence |
| --- | --- |
| `loadEffectiveGrants` runs `roleService.findMany({ filters: { name: { $eq: "Requestor" } }, ... limit: 1 })` unless the caller is a registered source service | Birthright is identified by display name today. The flag replaces that lookup in 01-06. |
| No seed or code assigns Requestor explicitly (`git grep` across `apps/backend/src`) | Requestor is implicit only. Explicit membership in a birthright role stays harmless and is not refused. |
| `apps/backend/src/api/role/content-types/role/schema.json` has no boolean attribute | The attribute is new. |
| `docs/migration/lms/idambox-lms-role-function-api-catalogue.draft.json`: Student `"birthright": true`, Tutor `"birthright": false` | The catalogue shape is already proposed for LMS. |

## Proposed delta

### Schema (`api::role.role`)

| Field | Strapi type | Constraints and meaning |
| --- | --- | --- |
| `birthright` | boolean | `required: true`, `default: false`. True means every eligible active human receives this Role's grants for its own Application, without explicit membership. |

### Semantics

1. A birthright Role grants only within its own Application (`Role.application`). Loading `csrm` grants never includes the `lms` birthright, and the reverse holds too.
2. Registered source service identities never receive any birthright grant. The existing exclusion moves from the Requestor name lookup to the birthright lookup unchanged.
3. The `iam` application cannot have a birthright Role. Setting `birthright: true` on a Role owned by `iam` is refused (`IDAMBOX_ROLE_BIRTHRIGHT_FORBIDDEN_APPLICATION`). A birthright Identity Provisioning role would hand SCIM provisioning authority to every person.
4. A Role used to hold the human-analyst-only operations (`HUMAN_SECURITY_ANALYST_ROLE_NAME`, `SECURITY_ANALYST_AGENT_ROLE_NAME`) keeps those name-based checks in the CSRM record-scope policy. Birthright changes nothing in them.
5. At most one birthright Role per Application, enforced as `lms-one-birthright-per-application.md` states.
6. If an Application has no birthright Role, the loader returns no birthright grants for it (fail closed). This matches today's behavior when no Requestor row exists.

### Catalogue

The role entries in both CSRM catalogue copies gain `"birthright"`: true for `role.requestor` and false for the other three (with `"application"`, see `lms-role-application.md`). The copies stay byte-identical.

### Seed

`seedCapabilityCatalogue` writes `birthright` from the catalogue on create. On an existing Role it changes the value only when the result still satisfies the one-birthright invariant; otherwise it throws `CATALOGUE_ROLE_BIRTHRIGHT_CONFLICT`. The first `true` for Requestor is applied by the ownership migration (`lms-requestor-migration.md`), not by the seed.

### JDL

`entity Role { name String required unique, description TextBlob, birthright Boolean required }`, with a comment: "Implicit role granted to every eligible active person for the owning Application; at most one per Application; default false."

### Generated types

`ApiRoleRole` gains `birthright: Schema.Attribute.Boolean & Schema.Attribute.Required & Schema.Attribute.DefaultTo<false>` (regenerated by Strapi).

## Defaults and backfill

The schema default is false. Plan 01-05 checks whether schema sync on the pinned runtime leaves existing rows NULL. If it does, the ownership migration writes `false` through the Document Service in the same pass that assigns owners. The loader treats only a stored `true` as a birthright (NULL is never a birthright). Requestor is set to true by the migration, after the uniqueness index exists.

## Migration order

Schema sync → slug migration → invariants (birthright uniqueness index) → ownership migration (owners plus `birthright`, Requestor true) → seeds → routes. The full order is in the approval manifest.

## Compatibility

- CSRM: the birthright lookup returns exactly the Requestor role once it is migrated. The CSRM grants of every human and of the analyst automation identity are unchanged, and registered source services stay excluded.
- The CSRM policy's other name constants stay as they are.
- Before app-scoped loading lands (01-06), the old name lookup keeps working, because the role is still called Requestor.

## Failure and rollback

The change is additive. The previous release ignores `birthright` and still finds Requestor by name, so rolling back the code restores today's behavior with no data change. A refused write rolls back its transaction.

## Required verification after approval

- Real Strapi on SQLite and PostgreSQL: default false on create; NULL handling for existing rows recorded; `birthright: true` on an `iam` role refused; a registered source service gets no birthright grant; an explicit member of a birthright role gets no duplicate operations in effective access.
- App isolation: a user with only the `lms` birthright gets no `csrm` grants, and the reverse (01-06 tests).
- The authorization matrix and the effective-access tests are unchanged for every CSRM fixture.

## Exact affected files

- `apps/backend/src/api/role/content-types/role/schema.json`
- `apps/backend/types/generated/contentTypes.d.ts` (regenerated)
- `docs/references/idambox-datamodel.jdl`
- Both CSRM catalogue copies (`docs/references/...` and `apps/backend/src/bootstrap/...`)
- `apps/backend/src/bootstrap/seed-csrm-data.ts`
- `apps/backend/src/platform/register-role-invariants.ts` (new)
- `apps/backend/src/policies/csrm-authorization.ts` and `apps/backend/src/platform/effective-grants.ts` (01-06: birthright lookup replaces the name lookup)
- `apps/backend/tests/lms-role-migration.integration.test.ts`, `apps/backend/tests/lms-effective-grants.integration.test.ts` (new)

## For the operator

Invariant 3 (no birthright role for `iam`) goes beyond the brief and is proposed as a security guard.
