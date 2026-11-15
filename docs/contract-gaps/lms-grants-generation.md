# LMS platform authorization: persistent grantsGeneration on IdamBoxUser

**Status:** Pending approval (whole-batch checkpoint, see `docs/contract-gaps/lms-platform-authorization-approval.md`)
**Date:** 2026-10-21
**Workstream:** lms, Phase 1 (prepared in plan 01-02; schema in plan 01-05, behavior in plan 01-07)
**Decision record:** `01-CONTEXT.md` P1-08, P1-19, P1-20; `01-RESEARCH.md` "Generation"; D-04; ADR 0007 decision 4
**Evidence revision:** `fff4131fad29a0d095dc80bb6f5f06c3b5aca19b`

## Gap and domain check

ADR 0007 adds an in-process grant cache: an LRU keyed by `(userDocumentId, applicationSlug)` with a 60 s TTL and memoisation within a request. Ordinary grant edits may reach other nodes within that TTL. Account disable must take effect on every node at once (P1-20). That needs a persisted value every node can compare against what it cached. Nothing persisted today changes on disable except `accountStatus`, and `accountStatus` cannot distinguish "disabled and re-enabled" from "never disabled". A grant set loaded before a disable could then be served again after a re-enable.

This record adds one integer to the existing `IdamBoxUser`. There is no new identity, session or revocation entity.

## Affected workstreams

- **lms** (owner of the change): cache and admission (01-07).
- **csrm** (reader): every CSRM protected request performs the admission check. `IdamBoxUser` is read throughout CSRM; the new field is private and appears in no CSRM projection.
- **iam** (owner of the write boundary): the bump runs inside `apps/backend/src/iam/identity/register-identity-writes.ts`, under the per-user lock and transaction that already commit `accountStatus: inactive` together with the Keycloak sync outbox work. SCIM deactivation, source deletion and administrative disable all pass through that boundary. The IAM write-discipline guarantees (every user write through the Document Service, no query-layer user mutation) are preserved.

## Current evidence

| Evidence | Consequence |
| --- | --- |
| `apps/backend/src/api/idambox-user/content-types/idambox-user/schema.json`: `accountStatus` (active/inactive), IAM fields, `roles`; no generation | The attribute is new. |
| `register-identity-writes.ts`: for `api::idambox-user.idambox-user` create/update/delete, `withIdentityUserLock(strapi, documentId, ...)` locks the user row (PostgreSQL `FOR UPDATE`; SQLite write lock) before every deciding read, then enqueues deactivation in the same transaction when the result is `inactive` | The transaction and lock boundary for an atomic bump already exist. |
| `apps/backend/src/keycloak/register-idambox-user-provisioning.ts`: an update that sets none of `PROVISIONED_FIELDS` skips Keycloak | A generation-only write never calls Keycloak. A disable write already carries `accountStatus` and follows the existing non-blocking deactivation path. |
| `csrm-keycloak-identity.ts` and the development identity middleware already read the user (`externalSubject` or email, `accountStatus`) on each request | Identity work outside the loader exists and is disclosed separately in the benchmark (P1-08). |
| Keycloak sync outbox has its own `generation` field (IAM record) | It is a different counter for outbox fencing. The names stay distinct and the two values are never coupled. |

## Proposed delta

### Schema (`api::idambox-user.idambox-user`)

| Field | Strapi type | Constraints and meaning |
| --- | --- | --- |
| `grantsGeneration` | integer | `required: true`, `default: 0`, `min: 0`, `private: true`. Server-owned. Incremented by exactly 1 on every active-to-inactive transition. Never decremented, never reset, and never written by any caller input. |

### Write discipline

1. Add `grantsGeneration` to the identity boundary's server-owned fields. Any create/update whose input contains it with a value other than the stored one is refused (`IAM_IDENTITY_FORBIDDEN`). That covers Content Manager, SCIM, seeds and internal callers. On create, an absent value takes the default 0, and a supplied value must be 0.
2. **Atomic bump:** in the USER branch of `registerIdentityWrites`, after `guardUser` and before `next()`, when `user.accountStatus === "active"` and the effective result is `inactive`, set `data.grantsGeneration = user.grantsGeneration + 1` in the same Document Service update. The update commits in the same transaction and under the same row lock as `accountStatus` and the outbox enqueue. No separate after-update hook, no second statement window, no query-layer write.
3. Checked arithmetic: at the integer maximum (2147483647) the write fails closed with `IDAMBOX_GRANTS_GENERATION_EXHAUSTED`. This is unreachable in practice (about two billion disables of one person) and is tested with a fixture value.
4. **Delete/recreate protection:** user delete is already refused for sourced, protected, registered-service and outbox-bearing users. For any other delete, admission fails because the authoritative read finds no row. A cache entry also records the numeric row `id`, so a later row can never match a stale entry, even if a `documentId` were reused.
5. Reactivation (inactive → active) does not bump. Entries created before the disable carry the old value and stay invalid. Reactivation keeps its existing blocking Keycloak enable and outbox cancellation.

### Admission protocol (implemented in 01-07; stated here because it defines the field's contract)

1. **Before admission:** read the authoritative user row by `documentId`: numeric `id`, `accountStatus`, `grantsGeneration`. This happens at least once per protected request, before the first grant decision, including on a cache hit or a memo hit. A memo is request-local and never outlives its request. Missing row, inactive status or a read failure → refuse (403, the same response as an absent identity).
2. **Cache hit** is valid only if `entry.userId === id`, `entry.generation === grantsGeneration` and the entry is younger than 60 s.
3. **Miss:** load app-scoped grants, then re-read `accountStatus` and `grantsGeneration`. If either changed, or the user is inactive, discard the result, do not cache it, and refuse. Cache only when the post-load generation equals the pre-load generation.
4. The authoritative read is a real database round trip. It is counted in the warm-path cost and never hidden in a cache-hit figure (P1-08; the step 10 comparison in `docs/performance/lms-go-no-go.md`).

### JDL

`entity IdamBoxUser { ..., grantsGeneration Integer required min(0) }`, with a comment: "Server-owned and private. Incremented atomically on every active-to-inactive transition. Lets every node refuse grants cached before a disable."

The JDL's `IdamBoxUser` does not list the IAM attributes approved in `docs/contract-gaps/iam-identity-model-and-leaver-sync.md` (that record excluded frozen-JDL changes). This record adds only `grantsGeneration` and does not reconcile that pre-existing drift. Reconciling it would be a separate change owned by `iam`.

### Generated types

`ApiIdamboxUserIdamboxUser` gains `grantsGeneration: Schema.Attribute.Integer & Schema.Attribute.Required & Schema.Attribute.Private & Schema.Attribute.DefaultTo<0> & Schema.Attribute.SetMinMax<{ min: 0 }, number>` (regenerated by Strapi). The CSRM web contract is unaffected: the field is private, and no specification schema projects it.

## Defaults and backfill

- The schema default is 0. Plan 01-05 records whether schema sync on the pinned runtime fills existing rows with 0 (column default) on SQLite and PostgreSQL.
- If NULLs remain, the bootstrap backfills `0` through the Document Service with a generation-only update. That changes no provisioned field (Keycloak is skipped) and passes the identity boundary under a trusted, migration-only authority that permits exactly NULL → 0. The boot then asserts that no NULL remains before seeds and routes.
- Admission treats a NULL generation as a failed read (refuse). An incomplete backfill can only deny, never admit.

## Migration order

Schema sync adds the column → (if needed) backfill to 0 → assertion of no NULLs → seeds → routes. Plan 01-05 lands the field. Plan 01-07 adds the bump and the admission protocol together with the cache: the cache must not ship without the admission check.

## Compatibility

- No public API exposes the field. SCIM projections map named attributes only and do not include it. The development and Keycloak identity middlewares keep their behavior.
- The IAM deactivation contract is unchanged. Inactive status and outbox work commit together without a Keycloak call, and a remote failure cannot roll the bump back, because the bump is part of the same local commit.
- The AST write guard and runtime write-discipline tests (`apps/backend/tests/iam-write-discipline.integration.test.ts`) keep passing, because the bump is a Document Service write inside the existing boundary.

## Failure and rollback

- If the bump cannot be written, the whole disable transaction rolls back. The disable is then not committed and the caller sees the error, exactly as for any other failed user write today.
- Rollback of the code: the previous release ignores the column and has no cache, so it reads the authoritative state on every call. Leave the column in place.

## Required verification after approval

- Unit tests: the cache key, TTL, bound and hit/miss validation rules.
- Integration (real Strapi, disposable DB): two independent cache instances over the same persistent state. A disable on one path invalidates the other on its next admission. A disable racing an in-flight load never caches or serves the loaded grants. Disable then re-enable never revives a pre-disable entry. A refused read fails closed. Caller-supplied `grantsGeneration` is refused on create, update, Content Manager and SCIM paths. The integer maximum fails closed.
- SCIM deactivation and source deletion bump exactly once per transition. Idempotent replays of the same inactive state do not bump.
- PostgreSQL with two Strapi instances: a disable on one node is refused on the other at the next request, independent of the TTL.

## Exact affected files

- `apps/backend/src/api/idambox-user/content-types/idambox-user/schema.json`
- `apps/backend/types/generated/contentTypes.d.ts` (regenerated)
- `docs/references/idambox-datamodel.jdl`
- `apps/backend/src/iam/identity/register-identity-writes.ts` (server-owned field, atomic bump)
- `apps/backend/src/platform/grant-cache.ts`, `apps/backend/src/platform/effective-grants.ts`, `apps/backend/src/platform/register-grant-invalidation.ts` (new, 01-07)
- `apps/backend/src/bootstrap/migrate-application-roles.ts` or a sibling bootstrap step (conditional backfill and assertion)
- `apps/backend/src/index.ts`
- `apps/backend/tests/lms-grant-cache.unit.test.ts`, `apps/backend/tests/lms-grant-revocation.integration.test.ts` (new)
- `docs/adr/0007-app-scoped-grants-and-grant-cache.md` (notes); an amendment note in `docs/adr/0002-keycloak-provisioning-blocks-the-user-write.md` recording that the deactivation commit also bumps `grantsGeneration`
