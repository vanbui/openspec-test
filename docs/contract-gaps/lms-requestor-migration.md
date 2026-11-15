# LMS platform authorization: Requestor and existing-role ownership migration

**Status:** Pending approval (whole-batch checkpoint, see `docs/contract-gaps/lms-platform-authorization-approval.md`)
**Date:** 2026-10-21
**Workstream:** lms, Phase 1 (prepared in plan 01-02; implemented in plan 01-05)
**Decision record:** `01-CONTEXT.md` P1-14 ("map existing roles using their authoritative catalogues, not guessed names"); `docs/migration/lms/PHASES.md` Phase 1 step 4; D-03; ADR 0007
**Evidence revision:** `fff4131fad29a0d095dc80bb6f5f06c3b5aca19b`

## Gap and domain check

After `Role.application`, `Role.birthright` and the one-birthright invariant land, every existing Role row needs an owner, and Requestor must become the `csrm` birthright. Nothing in the database records ownership today. It has to be derived from authoritative sources without disturbing any existing grant, membership or IAM service binding.

## Affected workstreams

- **csrm**: Requestor, Security Analyst and Security Analyst Agent are migrated to owner `csrm`. Every member and Function link is preserved.
- **iam**: Identity Provisioning is migrated to owner `iam`. Its registered source service members and source bindings are preserved, and the IAM write boundary re-validates them during the migration writes.
- **lms**: Student and Tutor do not exist yet; they are created by the Phase 3 seed. The migration must not create, guess or adopt LMS roles.

## Authoritative inputs

| Input | Digest of committed content at the evidence revision (SHA-256) | Role → owner it supplies |
| --- | --- | --- |
| `docs/references/idambox-csrm-role-function-api-catalogue.json` and `apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json` (byte-identical) | `ab590a4029b58849385c9f0d2fc5279db957900eafec2dce1e6610f9b4ab1076` | Security Analyst, Security Analyst Agent, Requestor → `csrm`; Identity Provisioning → `iam`. Today the seed partitions `function.identity_provisioning.api` to the IAM application and every other Function to CSRM (`seedCapabilityCatalogue`). After this batch the catalogue states the owner explicitly (`lms-role-application.md`). |
| `docs/migration/lms/idambox-lms-role-function-api-catalogue.draft.json` | `b45e111882a977e2a2ef075ea85301ad7457a8b7a787e95d36c57df546475889` | Student (birthright), Tutor → `lms`. Used only to recognize these names if they already exist in a database (see the rules below). |

These are the two catalogues. A Role row is matched to a catalogue entry by the identity key the seed already uses: exact equality of the unique `Role.name` with the catalogue entry's `name`. This is the seed's existing key, not inference from a display label. Application ownership is never inferred from a role's name, description or Function names.

## Derivation rules (read-only planning pass)

For every Role row, the migration first computes a plan without writing:

| Case | Outcome |
| --- | --- |
| Row matches a CSRM catalogue entry, and every linked Function's persisted `application` is the catalogue owner | Owner = catalogue owner; birthright = catalogue value. |
| Row matches a CSRM catalogue entry, and some linked Function belongs to another Application | **Blocked: mixed application.** |
| Row matches an LMS draft entry (Student/Tutor) | **Blocked: LMS role before the Phase 3 seed.** Its Application `lms` and catalogue are not yet seeded. |
| Row matches no catalogue entry, and all linked Functions belong to exactly one Application | Owner = that Application (taken from the persisted `Function.application` relations, never from names); birthright = false. Reported for operator review. |
| Row matches no catalogue entry and has no linked Functions | **Blocked: no evidence of ownership.** |
| Row matches no catalogue entry, and its Functions span several Applications | **Blocked: mixed application.** |
| Row already has an owner equal to the derived owner | No-op (idempotent). |
| Row already has an owner different from the derived owner | **Blocked: conflicting stored owner.** The migration never reassigns. |
| More than one Role would be a birthright for one Application | **Blocked: birthright conflict.** |
| The derived owner's Application row does not exist (by canonical slug, after `lms-application-slugs.md`) | **Blocked: missing application.** |

**Any blocked row blocks the whole migration.** Nothing is written. The boot stops with a report that lists each blocked Role by `documentId` and reason code (no personal data, no member lists). Resolving a block needs a decision outside this record: an operator fixes the data, or this record gains an explicit owner map. Either way the case returns to approval.

## Write pass (only when the plan has no block)

1. Inside one outer transaction, so the pass is all-or-nothing, update each Role whose plan is not a no-op through the Document Service with `data: { application, birthright }` and nothing else. Each write runs the role invariants and the IAM boundary checks (registered source services re-validated). Identity Provisioning keeps its members.
2. Write non-birthright Roles first and Requestor's `birthright: true` last, so the uniqueness index arbitrates the only birthright write.
3. If schema sync left `birthright` NULL (see `lms-role-birthright.md`), the same update writes `false`.
4. Afterwards, verify that every Role has exactly one owner, that each Role's Functions belong to its owner, that `csrm` has exactly one birthright (Requestor) and `iam` none, that membership and Function link counts per Role equal the pre-migration counts, and that every registered source service still validates. Any failure rolls back and stops the boot.

### What is preserved

- Role `documentId` and numeric `id`: rows are updated in place, never deleted and recreated.
- `Role.functions` and `Role.idamboxUsers` / `IdamBoxUser.roles` links. The update omits both relations, so Strapi leaves their link rows untouched. The post-check counts prove it.
- Every FunctionAPI and Function row.
- IAM service roles and source bindings: `IdentitySource.serviceUser`, the protected service user and its sole Identity Provisioning membership.
- Keycloak sync outbox rows and IdamBoxUser rows. The migration writes no user.

## Where it runs

A bootstrap step (`apps/backend/src/bootstrap/migrate-application-roles.ts`) that runs on every boot, whatever the seed flags say, because ownership is required for authorization even when no seed runs. It runs after the canonical slug migration and the database invariants, and before seeds, workers and route serving. Administration boot mode also runs it (it is an invariant, not a fixture). Once every row is a no-op, a run costs only the planning reads.

## Compatibility

- CSRM grants are byte-for-byte unchanged, proven by the unchanged authorization matrix and effective-access tests.
- IAM provisioning is unchanged, proven by the `iam-*` suites.
- If the migration cannot run (a block), the new release refuses to start rather than serving with unowned roles. Unowned roles under app-scoped loading would strip every CSRM grant. The previous release stays deployable.

## Failure and rollback

- Planning blocks: no write, boot refused, report emitted. Roll back to the previous release, which ignores the new fields.
- A write or post-check failure: the outer transaction rolls back and the boot is refused.
- After a successful migration, the previous release still works: it ignores `application`, `birthright` and the derived key, and finds Requestor by name.

## Required verification after approval

- Disposable SQLite and PostgreSQL databases seeded at the evidence revision: the migration assigns the four owners, sets Requestor birthright, keeps every `documentId`, membership and Function link (exact before/after comparison), and is a no-op on the second run.
- Every block case above, each proving that no row changed.
- A database with registered source services and pending outbox rows (IAM fixtures): bindings still validate and outbox rows are untouched.
- `pnpm --dir apps/backend test`, including the authorization matrix and the `iam-*` suites.

## Exact affected files

- `apps/backend/src/bootstrap/migrate-application-roles.ts` (new)
- `apps/backend/src/index.ts` (bootstrap order)
- `apps/backend/src/bootstrap/seed-csrm-data.ts` (seed verifies owners and never reassigns)
- `apps/backend/tests/lms-role-migration.integration.test.ts` (new)
- Read-only inputs: both CSRM catalogue copies and the LMS draft catalogue. The draft is a migration input and is not edited here (D-30).
