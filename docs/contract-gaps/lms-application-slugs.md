# LMS platform authorization: canonical Application slugs

**Status:** Pending approval (whole-batch checkpoint, see `docs/contract-gaps/lms-platform-authorization-approval.md`)
**Date:** 2026-10-21
**Workstream:** lms, Phase 1 (prepared in plan 01-02; implemented with plan 01-05, before any app-scoped filter in 01-06)
**Decision record:** `01-RESEARCH.md` evidence row for `seed-csrm-data.ts`; D-04 (loader filters on `application.slug`), D-28 (application slug `lms`, display name "IdamBox LMS"); `docs/migration/lms/idambox-lms-role-function-api-catalogue.draft.json` (`application.slug: "lms"`)
**Evidence revision:** `fff4131fad29a0d095dc80bb6f5f06c3b5aca19b`

## Gap and domain check

The Phase 1 design, ADR 0007 and the LMS inputs call applications `csrm`, `lms` and (for IAM) `iam`, and filter Functions by `application.slug`. The persisted Application rows use different slugs: `idambox-csrm` and `idambox-iam`, plus `idambox-lms` when the core sample seed runs. An app-scoped loader that filters on `slug = "csrm"` against a database that holds `idambox-csrm` matches no Function. That would silently strip every CSRM grant: it fails closed, but it is a total CSRM outage. Filtering on a nonexistent `csrm` slug is therefore unsafe. A canonical slug must exist in the database before the first app-scoped filter.

This record changes data (Application rows) and the code that hard-codes the old slugs. It introduces no entity. Catalogue identifiers (`role.*`, `function.*`, `function.*.api.NN`) are identifiers, not slugs, and are preserved exactly.

## Affected workstreams

- **csrm**: its Application row `IdamBox CSRM` changes slug `idambox-csrm` → `csrm`. Its `documentId`, name and every Function relation are preserved. No CSRM web code reads the slug. The OIDC client id `idambox-csrm` is unrelated and unchanged.
- **iam**: its Application row `IdamBox IAM` changes slug `idambox-iam` → `iam`, and four IAM source files hard-code `"idambox-iam"` (below). They must read the canonical slug in the same release, or every registered source principal fails validation and SCIM refuses all requests (fail closed).
- **lms**: the canonical `lms` slug is required by D-28, the LMS catalogue (Phase 3) and the token map. A core-seeded `IdamBox LMS` row with slug `idambox-lms` would otherwise collide with the Phase 3 seed by unique name.

## Current evidence

| Evidence | Consequence |
| --- | --- |
| `apps/backend/src/bootstrap/seed-csrm-data.ts`: `CSRM_APPLICATION_SLUG = "idambox-csrm"`, `IAM_APPLICATION_SLUG = "idambox-iam"`; finds Applications by slug and upserts them; partitions Functions to them | The seed writes and reads the old slugs. |
| `apps/backend/src/bootstrap/seed-core-data.ts` (`IDAMBOX_SEED_CORE`): seeds `IdamBox IAM` (slugify → `idambox-iam`), `IdamBox Compliance` (`idambox-compliance`), `IdamBox Automation` (`idambox-automation`), `IdamBox Crypto Manager` (`idambox-crypto-manager`), `IdamBox LMS` (`idambox-lms`), `IdamBox CSRM` (explicit `idambox-csrm`) | It creates an `IdamBox LMS` row with a non-canonical slug. Compliance, Automation and Crypto Manager own no Functions and are not part of this change. |
| `"idambox-iam"` hard-coded in `apps/backend/src/iam/identity/register-identity-writes.ts` (`dedicatedRoles`), `apps/backend/src/iam/identity/source-principal.ts`, `apps/backend/src/iam/identity/write-context.ts`, `apps/backend/src/iam/scim/source-context.ts` | The IAM service grant is recognized by this slug. |
| Tests that create or assert old slugs: `apps/backend/tests/iam-identity`, `iam-keycloak-sync`, `iam-ownership`, `iam-password-setup`, `iam-scim-auth` (unit and integration), `iam-scim-boundary.unit`, `iam-scim-patch`, `iam-scim-query`, `iam-scim-token-cli.unit`, `iam-scim-token`, `iam-service-isolation`, `iam-source-registration`, `iam-write-discipline`, `iam-journey-bootstrap`, `keycloak-provisioning`, `served-operations` (`*.integration.test.ts` unless marked unit), `tests/helpers/iam-process-runner.ts`, `tests/helpers/iam-live-keycloak-gate.ts` | Fixtures must use the canonical slug. The `idambox-csrm` **client id** values in Keycloak tests and helpers stay. |
| `api::application.application` schema: `slug` is `uid` (targetField `name`), required, without `unique: true`; the JDL states `slug String required unique` | Database-level slug uniqueness is not declared. Plan 01-05 verifies what the pinned runtime enforces. The migration checks duplicates itself either way. |

## Proposed delta

### Canonical slugs

| Application name | Old slug | Canonical slug |
| --- | --- | --- |
| IdamBox CSRM | `idambox-csrm` | `csrm` |
| IdamBox IAM | `idambox-iam` | `iam` |
| IdamBox LMS | `idambox-lms` (core sample seed only) | `lms` |

Other core sample rows keep their slugs.

### In-place migration (bootstrap, before role ownership, seeds, workers and routes)

For each mapping (old → canonical, expected name):

| Database state | Action |
| --- | --- |
| One row with the old slug, no row with the canonical slug | Update that row's `slug` in place through the Document Service (the Application write runs inside the IAM identity transaction, which re-validates every registered source service). `documentId`, numeric id, name, status, description and every `Function.application` link are untouched. |
| No row with the old slug, one row with the canonical slug | Already migrated: no-op (idempotent). |
| Neither | No-op. The seed creates the canonical row when its flag is on. |
| Rows with both the old and the canonical slug | **Blocked: collision.** Never merged, never chosen. |
| More than one row with the old slug or with the canonical slug | **Blocked: duplicate slug.** |
| The expected name is held by a row whose slug is neither the old nor the canonical slug | **Blocked: mixed mapping.** |
| The row with the old slug has a different name from the expected one | **Blocked: mixed mapping.** |

All mappings are planned read-only first. Any block means nothing is written and the boot is refused, with a report naming the Application `documentId`s and reason codes. Otherwise the writes run in one outer transaction, and a post-check confirms that each canonical row exists at most once, carries the same `documentId` as before, and has the same Function link count.

### Code

- `seed-csrm-data.ts`: `CSRM_APPLICATION_SLUG = "csrm"`, `IAM_APPLICATION_SLUG = "iam"`.
- `seed-core-data.ts`: explicit slugs `iam`, `lms`, `csrm` for those three rows. The others are unchanged.
- One exported constant set (for example `apps/backend/src/platform/application-slugs.ts`: `CSRM`, `IAM`, `LMS`) used by the four IAM files instead of the literal `"idambox-iam"`, by the seeds and by the application registry (`lms-application-flags.md`).
- Tests and helpers listed above switch to the canonical slugs. Assertions on the CSRM/IAM partition in `served-operations.integration.test.ts` switch to `csrm`/`iam`.

### Application slug uniqueness

After schema sync, the database invariant step ensures a single-column unique index on the Application slug column (metadata-derived identifiers, bounded index name), unless the pinned runtime already creates one. The boot fails closed on duplicates. This makes the JDL's existing `slug ... unique` true at the database. It is additive and changes no schema attribute.

### Rollback command

The migration module also exposes the reverse mapping (canonical → old) under the same collision rules, run only through the existing administration boot mode before starting the previous release. Tests cover it.

## Defaults and backfill

Not applicable beyond the migration above. New databases get canonical slugs directly from the seeds.

## Migration order

Schema sync → **slug migration** → database invariants (slug uniqueness, birthright uniqueness) → role ownership migration (`lms-requestor-migration.md`, which looks owners up by canonical slug) → seeds → workers and routes. The IAM code reading `iam` ships in the same release as the migration.

## Compatibility

- CSRM behavior is unchanged: today's CSRM loader does not filter by slug, and after 01-06 it filters on `csrm`, which exists from the first boot of that release.
- IAM: the four IAM checks read `iam` in the same release. During a rolling deployment, a node still running the previous release fails SCIM source-principal validation once the slug is migrated (fail closed; midPoint retries). Drain previous-release nodes before the migrating release starts, or accept a bounded SCIM refusal window. CSRM traffic is unaffected on both versions.
- Keycloak client ids, environment values (`KEYCLOAK_TOKEN_CLIENT_ID=idambox-csrm`), web OIDC settings and `docker/README.md` client tables do not change.

## Alternative not proposed

A compatibility map, keeping the persisted `idambox-*` slugs and mapping logical names to them in one place, would avoid the data change. It would also keep two names for each application indefinitely, contradict D-28's `lms` slug, and force every future catalogue and filter through the map. **An approved compatibility map may replace the canonical migration only by updating this record and reapproving the batch.** Filtering on a canonical slug that does not exist in the database is unsafe under either choice.

## Failure and rollback

- Planning block: boot refused, no write, report emitted. The previous release keeps working on the old slugs.
- After migration: run the reverse command, then start the previous release. Function and Role links are unaffected in both directions because only the slug column changes.

## Required verification after approval

- Disposable SQLite and PostgreSQL databases seeded at the evidence revision, both with `IDAMBOX_SEED_CORE` on and off: the migration renames in place (same `documentId`s and Function links), a second run is a no-op, and every block case refuses without writing.
- With registered source services and SCIM token fixtures: source principals still validate after migration, and SCIM requests keep working (`iam-*` suites with canonical fixtures).
- The reverse command restores the old slugs, and the previous seed code finds them.
- The slug unique index exists after boot, and a pre-seeded duplicate fails the boot.
- `pnpm --dir apps/backend test`, including `served-operations` and the authorization matrix.

## Exact affected files

- `apps/backend/src/bootstrap/migrate-application-slugs.ts` (new; may be combined with `migrate-application-roles.ts` if plan 01-05 prefers one module, keeping separate reports)
- `apps/backend/src/platform/application-slugs.ts` (new)
- `apps/backend/src/bootstrap/seed-csrm-data.ts`, `apps/backend/src/bootstrap/seed-core-data.ts`
- `apps/backend/src/iam/identity/register-identity-writes.ts`, `apps/backend/src/iam/identity/source-principal.ts`, `apps/backend/src/iam/identity/write-context.ts`, `apps/backend/src/iam/scim/source-context.ts`
- `apps/backend/src/platform/register-role-invariants.ts` (or the database invariant module that ensures the slug index)
- `apps/backend/src/index.ts`
- The test files and helpers listed under "Current evidence"
- `docs/references/idambox-datamodel.jdl`: no change (it already declares `slug` unique and names no slug values)
