# LMS platform authorization: route policy configuration and the served-operations inventory

**Status:** Pending approval (whole-batch checkpoint, see `docs/contract-gaps/lms-platform-authorization-approval.md`)
**Date:** 2026-10-21
**Workstream:** lms, Phase 1 (prepared in plan 01-02; implemented in plan 01-08)
**Decision record:** `01-CONTEXT.md` P1-21 ("preserve the existing authorization matrix unchanged as the regression oracle"); D-05; ADR 0007 decision 5
**Evidence revision:** `fff4131fad29a0d095dc80bb6f5f06c3b5aca19b`

## Why this record joins the batch

01-02's inventory found that the policy split in plan 01-08 touches a checked-in shared reference and the regression oracle's own inputs, not only policy code:

- `docs/references/served-operations.json` records, for every served route, `policyOperation` and the verbatim `policyConfig` of `global::csrm-authorization`. `apps/backend/tests/served-operations.integration.test.ts` locates that config by the policy name (`CSRM_AUTHORIZATION_POLICY = "global::csrm-authorization"`) and compares it with the inventory.
- `apps/backend/tests/authorization-matrix.integration.test.ts` keys every row on that inventory. It also reads the **source text** of `apps/backend/src/policies/csrm-authorization.ts`, asserting that each human-analyst-only and service-identity-refused operation literal appears there and that `SERVICE_IDENTITY_REFUSED_OPERATIONS` is exported from it.

If 01-08 renamed the CSRM route policy, rewrote route configs or moved those literals to another file, the shared inventory would have to change, and the "unchanged" matrix would fail or need edits. Plan 01-02 requires such a shared delta to join this batch.

## Affected workstreams

- **csrm**: owns the matrix expectations and the served-operations inventory. Neither may change in substance.
- **lms**: needs the generic grant gate `global::idambox-function-api { application, operation }` for its own routes (Phase 4) and for application isolation tests.
- **iam**: SCIM routes use their own source-principal guards and are not migrated (plan 01-08 "audit rather than indiscriminately replacing their guards").

## Proposed delta (option A, the one this batch approves)

1. **CSRM route configs stay byte-identical, with one stated exception.** Every CSRM route keeps `global::csrm-app-enabled` and `{ name: "global::csrm-authorization", config: { operation, ...existing fields } }`. The exception is the platform route `GET /api/v1/me/access` (`lms-effective-access.md`). Its application comes from the validated `application` query, so its policies become `{ name: "global::idambox-app-enabled", config: { application: "requested" } }` and `{ name: "global::csrm-authorization", config: { operation: "GET:/api/v1/me/access", application: "requested" } }`. With `application: "requested"`, the composite takes the application from the validated query (default `csrm`) instead of the fixed `csrm`, and applies CSRM record scope only when that application is `csrm`. The only change to `docs/references/served-operations.json` is that row's `policyConfig`, which becomes `{ "operation": "GET:/api/v1/me/access", "application": "requested" }`. Its `policyOperation`, catalogue URL, Function API ids and roles are unchanged. Without this exception, a deployment with CSRM disabled could never read LMS access, because `global::csrm-app-enabled` would refuse it first.
2. **`global::csrm-authorization` becomes the CSRM composite.** It runs, in order: (a) the generic grant gate, the same function that backs `global::idambox-function-api`, with `application: "csrm"` and the route's operation, including the client binding from `lms-token-audiences.md` and the admission protocol from `lms-grants-generation.md`; then (b) `csrm-record-scope`, which carries the complete remaining CSRM policy (ownership, collection scopes, release and closed rules, human-only and service-identity restrictions, `underlyingRead`, eligibility) and keeps the `ctx.state.csrmAuthorization` shape that services consume. Both layers are enforced server-side on every CSRM route.
3. **The refusal-set literals stay in `csrm-authorization.ts`.** `HUMAN_ANALYST_ONLY_OPERATIONS`, `SERVICE_IDENTITY_REFUSED_OPERATIONS` and the operation literals the matrix searches for stay defined and exported there; `csrm-record-scope.ts` imports them. The matrix's source assertions keep passing without edits.
4. **`global::idambox-function-api` is registered as its own policy** for non-CSRM routes (LMS in Phase 4; test-only routes in Phase 1). It takes `{ application, operation }` and refuses unknown applications at registration.
5. **Matrix and inventory:** expectations, rows and actors are unchanged. `pnpm --dir apps/backend test` must pass with `apps/backend/tests/authorization-matrix.integration.test.ts`, `apps/backend/tests/fixtures/authorization-matrix.ts` and `apps/backend/tests/served-operations.integration.test.ts` byte-identical. `docs/references/served-operations.json` differs only by the one `policyConfig` field stated in item 1.

## Alternative not proposed (option B)

Each CSRM route lists the two policies explicitly (`global::idambox-function-api { application: "csrm", operation }` plus `global::csrm-record-scope { ... }`). That makes the layering visible in route files. It also rewrites `policyConfig` for every row of `docs/references/served-operations.json` and changes the served-operations test's policy lookup. Choosing option B requires updating this record (with the exact inventory diff) and reapproving the batch.

## Current evidence

- Route files under `apps/backend/src/api/csrm-*/routes/` (listed in plan 01-08's `files_modified`) all use `global::csrm-authorization`. Several also use `administrationListOperation` and other config fields, which option A preserves as they are.
- `served-operations.json` row example: `GET /api/v1/me/access` with `policyOperation` and `policyConfig: { "operation": "GET:/api/v1/me/access" }`.

## Defaults and backfill

None.

## Migration order

Plan 01-08, after app-scoped loading (01-06) and the cache and admission protocol (01-07), before audience binding (01-09) supplies the verified client.

## Compatibility

CSRM behavior and every denial sentence are unchanged. Under option A the route files are unchanged except `apps/backend/src/api/csrm-current-user/routes/access.ts` (item 1, implemented with plan 01-10). Plan 01-08 touches its other listed route files only if the trace finds a route that bypasses the composite.

## Failure and rollback

Code, plus the one inventory field in item 1. Rolling back restores the single-policy implementation and that row. No data is involved.

## Required verification after approval

- The traced read `GET /api/v1/my_requests` goes through app-enabled → generic gate (`csrm`) → CSRM record scope → handler, proven before the rest of the work.
- The unchanged matrix, served-operations and contract-catalogue suites pass with their files byte-identical (checked by digest in the plan's evidence).
- New isolation tests on test-only routes: wrong application, disabled application, no grant, and client mismatch are each refused by the generic gate.

## Exact affected files

- `apps/backend/src/policies/idambox-function-api.ts` (new), `apps/backend/src/policies/csrm-record-scope.ts` (new), `apps/backend/src/policies/csrm-authorization.ts` (composite; literals stay)
- `apps/backend/src/platform/effective-grants.ts`
- `apps/backend/src/middlewares/csrm-development-identity.ts` (explicit `csrm` binding, shared with `lms-token-audiences.md`)
- `apps/backend/src/policies/idambox-app-enabled.ts` (accepts `application: "requested"`, shared with `lms-application-flags.md`)
- `apps/backend/src/api/csrm-current-user/routes/access.ts` and the `/api/v1/me/access` row of `docs/references/served-operations.json` (item 1 only)
- `apps/backend/tests/lms-policy-isolation.integration.test.ts` (new)
- Must stay byte-identical: `apps/backend/tests/authorization-matrix.integration.test.ts`, `apps/backend/tests/fixtures/authorization-matrix.ts`, `apps/backend/tests/served-operations.integration.test.ts`, and every other row of `docs/references/served-operations.json`
