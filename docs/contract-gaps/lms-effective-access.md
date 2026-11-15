# LMS platform authorization: application-aware effective access

**Status:** Pending approval (whole-batch checkpoint, see `docs/contract-gaps/lms-platform-authorization-approval.md`)
**Date:** 2026-10-21
**Workstream:** lms, Phase 1 (prepared in plan 01-02; implemented in plan 01-10)
**Decision record:** `01-CONTEXT.md` P1-22, P1-23 and "Contract mismatch to include in the approval batch"; `docs/migration/lms/PHASES.md` Phase 1 step 9; D-04, D-06, D-10; ADR 0004; ADR 0007
**Evidence revision:** `fff4131fad29a0d095dc80bb6f5f06c3b5aca19b`

## Gap and domain check

The served operation is `GET:/api/v1/me/access`. Its specification path is `/v1/me/access`, operationId `current-user/get-access`, under the `/api` prefix. It returns the caller's CSRM effective access and rejects every query key. The migration inputs name a different, logical operation, `current_user/effective_access?application=lms`, in three places:

- `docs/migration/lms/PHASES.md`, Phase 1 step 9;
- `docs/migration/lms/SOURCE-INVENTORY.md` (source `me` maps to `GET /api/v1/current_user/effective_access (platform)`);
- `docs/migration/lms/idambox-lms-role-function-api-catalogue.draft.json` (FunctionAPI url `GET:/api/v1/current_user/effective_access`).

No route serves that URL, and adding one would duplicate an existing operation. **This record keeps `/api/v1/me/access` as the one public boundary and adds an optional `application` query parameter.** It neither renames nor aliases the endpoint. The logical name in the migration inputs is mapped to the existing operation, and the input files are not edited here (D-30).

## Affected workstreams

- **csrm** (existing caller): `apps/csrm/src/features/access/access-service.ts` calls `client.GET('/v1/me/access')` with no query. Its response shape, ordering and semantics are unchanged. The `csrm` workstream regenerates its typed client (`pnpm --dir apps/csrm api:check`); the only change is a new optional query parameter type.
- **lms** (new caller): the LMS web (Phase 5) calls `GET /api/v1/me/access?application=lms` through `packages/strapi-client`, with its own `idambox-lms` token (D-06, D-10). There is no frontend facade.
- **iam**: no human effective access exists for `iam`. `application=iam` is refused like any non-human application, and SCIM is unaffected.

## Current evidence

| Evidence | Consequence |
| --- | --- |
| `apps/backend/src/api/csrm-current-user/routes/access.ts`: `GET /v1/me/access`, `content-api-token`, policies `global::csrm-app-enabled` + `global::csrm-authorization { operation: "GET:/api/v1/me/access" }` | The route is CSRM-bound today. |
| `controllers/access.ts`: any query key → 400 `CSRM access query is invalid.`; no identity → 403 `CSRM FunctionAPI access is denied.` | The validation must widen to exactly one optional key. |
| `services/effective-access.ts`: `summariseEffectiveAccess` returns `{ displayName, functions (menu Functions sorted by menuPath), operations (sorted) }`, with CSRM's human-analyst-only and service-identity filters | The projection, sorting and filters stay as they are for `csrm`. |
| `docs/references/specification.json`: no `parameters`; description says "The operation takes no query parameters: any query key is rejected with 400"; responses 200 `CurrentUserAccessResponse`, 400 `CurrentUserAccessBadRequest`, 403 `CurrentUserAccessForbidden` | The parameter and description change; the schemas and response set do not. |
| `docs/references/served-operations.json` row `GET /api/v1/me/access` (catalogueUrl `GET:/api/v1/me/access`, functionApiIds `function.current_user.access_api.api.01`, all three CSRM roles) | The served operation and catalogue URL are unchanged. The policy-config column follows `lms-route-policy-inventory.md`. |

## Proposed contract

### Query

| Parameter | In | Required | Schema | Meaning |
| --- | --- | --- | --- | --- |
| `application` | query | no | `type: string`, `minLength: 1`, `maxLength: 32`, `pattern: ^[a-z][a-z0-9-]*$`, `default: csrm` | The Application whose effective access is returned. Omitted means `csrm`. |

Validation, before any grant loading:

- **400** (`CurrentUserAccessBadRequest`, existing message) if any key other than `application` is present, if `application` is repeated (array form, for example `?application=lms&application=csrm`), empty, not a scalar string, outside the pattern or too long, or carries bracket or object syntax.
- **403** (`CurrentUserAccessForbidden`, existing message) if the application is unknown to the server's application registry, is disabled (`lms-application-flags.md`), has no active Application row, is not a human application (`iam`), or is inconsistent with the authenticated client (`lms-token-audiences.md`). Unknown and disabled applications get the same response, so the endpoint does not reveal which applications exist.
- The value is case-sensitive and never normalized.

### Authorization

1. Resolve the selected application from the validated query (default `csrm`).
2. When a verified Keycloak client is bound to the request, its mapped application must equal the selected application. Otherwise 403. The query can only narrow; it never establishes the binding. An `idambox-csrm` token cannot read `lms` access. An `idambox-lms` token that omits the parameter selects `csrm`, mismatches, and is refused, so the LMS web always sends `application=lms`.
3. Under the guarded development identity bridge (no verified client; already ignored while token verification is on, and refused in production), the request is bound explicitly to `csrm`, as plan 01-08 states for that bridge. `application=lms` is therefore refused there. Test harnesses may bind another application through test-only configuration that no caller controls and that does not exist in production. Extending the development bridge to LMS local development is a later change that needs its own record.
4. The caller must hold `GET:/api/v1/me/access` within the selected application's grants: its explicit Roles of that application plus that application's birthright Role (`lms-role-birthright.md`), loaded app-scoped through the admission protocol (`lms-grants-generation.md`).
5. The response projects only the selected application's Functions and FunctionAPI operations.

### Response

The shape is unchanged (`CurrentUserAccessResponse` → `CurrentUserAccess { displayName, functions[{ name, menuPath }], operations[] }`). Ordering is unchanged: functions by `menuPath` (`localeCompare`), operations sorted. For `csrm`, the human-analyst-only and service-identity filters apply exactly as today. For `lms` no CSRM filter applies; LMS-specific filtering arrives with `lms-record-scope` (Phase 3) and needs no contract change.

### Catalogue obligations

- CSRM: unchanged. `function.current_user.access_api` (application `csrm`) holds `GET:/api/v1/me/access` for all three CSRM roles.
- LMS: when Phase 3 moves the draft catalogue into `apps/backend/src/bootstrap/`, the Current User Access FunctionAPI url must be `GET:/api/v1/me/access` instead of the draft's `GET:/api/v1/current_user/effective_access`, held by a Function of application `lms` that both Student and Tutor hold. Until then `application=lms` grants nothing and is refused (fail closed).

### Specification delta (`docs/references/specification.json`, path `/v1/me/access`, `get`)

- Add the `application` parameter exactly as tabled.
- Replace the sentence "The operation takes no query parameters: any query key is rejected with 400." with: "The only accepted query parameter is `application` (default `csrm`). Any other key, a repeated or malformed value is rejected with 400. An unknown, disabled, non-human or client-mismatched application is refused with 403. The response lists only the selected application's Functions and operations."
- Update the two existing response descriptions: 400 becomes "The request carried an unsupported, repeated or malformed query parameter"; 403 becomes "No active IdamBox User was resolved for the caller, or the selected application is refused".
- The operationId, path, tags and schemas stay unchanged. No new path, operationId or schema is added.

## Defaults and backfill

None. This is a request-time contract. An omitted parameter reproduces today's behavior.

## Migration order

Implement after app-scoped loading (01-06), the cache and admission (01-07), the policy split (01-08) and client binding (01-09). The specification and the generated CSRM types change in the same plan as the controller.

## Compatibility

- Existing CSRM callers send no query and get an identical response, proven by the unchanged authorization matrix and the existing effective-access tests.
- At the evidence revision no backend or web test pins the no-query rule; only the controller enforces it. The new tests pin the narrowed rule ("any key other than `application` returns 400"). This intentional contract change is limited to the new key.
- The error messages stay exactly as they are (they are CSRM-worded; renaming them would be a separate contract change).
- `docs/references/served-operations.json` keeps the same served row, operation, catalogue URL, Function API ids and roles. Only that row's `policyConfig` gains `"application": "requested"` (`lms-route-policy-inventory.md`, item 1). The route's app gate becomes `global::idambox-app-enabled { application: "requested" }`, so an LMS access read does not depend on CSRM being enabled. A CSRM access read still requires CSRM to be enabled, as today.

## Failure and rollback

Rolling back the code and specification restores the no-query contract. CSRM callers are unaffected either way, because they never send the parameter.

## Required verification after approval

- Mounted Strapi tests: an omitted parameter equals today's response for every CSRM fixture; `application=csrm` equals an omitted parameter; `application=lms` with LMS grants returns only LMS Functions and operations; unknown, disabled, `iam`, mismatched-client, empty, repeated, uppercase, extra-key, bracket-form and over-long values each give the specified status. Denial discloses nothing.
- Signed-token tests (fake Keycloak server, no live service): a csrm token cannot read lms; an lms token without the parameter is refused.
- Contract: the specification declares the parameter. `pnpm --dir apps/csrm api:check` regenerates `apps/csrm/src/lib/api/generated/schema.d.ts` with only the optional query type added, and `pnpm --dir apps/csrm typecheck` / `test` pass unchanged.

## Exact affected files

- `apps/backend/src/api/csrm-current-user/controllers/access.ts`
- `apps/backend/src/api/csrm-current-user/services/effective-access.ts`
- `apps/backend/src/api/csrm-current-user/routes/access.ts` (policies as stated in `lms-route-policy-inventory.md`, item 1)
- `docs/references/served-operations.json` (the `/api/v1/me/access` row's `policyConfig` only)
- `docs/references/specification.json`
- `apps/csrm/src/lib/api/generated/schema.d.ts` (regenerated)
- `apps/backend/tests/lms-effective-access.integration.test.ts` (new)
- Phase 3 obligation, not edited here: the LMS catalogue's Current User Access FunctionAPI url
