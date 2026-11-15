# LMS platform authorization: multiple token audiences and client-to-application binding

**Status:** Pending approval (whole-batch checkpoint, see `docs/contract-gaps/lms-platform-authorization-approval.md`)
**Date:** 2026-10-21
**Workstream:** lms, Phase 1 (prepared in plan 01-02; implemented in plan 01-09)
**Decision record:** `01-CONTEXT.md` P1-22, P1-24; `01-RESEARCH.md` "Multiple clients"; D-06, D-28; ADR 0004 (token verification and transport); ADR 0007 decision 6
**Evidence revision:** `fff4131fad29a0d095dc80bb6f5f06c3b5aca19b`

## Gap and domain check

Strapi accepts tokens for exactly one client today. `KEYCLOAK_TOKEN_CLIENT_ID` must appear in `aud` and equal `azp`. The verifier returns only `sub`, so nothing downstream knows which application the token was issued to. D-06 puts LMS in the same realm with its own confidential client `idambox-lms`. Sharing a realm must not let a CSRM token call LMS routes, or an LMS token call CSRM routes. This record changes the shared verification configuration and the identity state that policies read. It preserves ADR 0004's verification rules and transport headers.

Keycloak client ids (`idambox-csrm`, `idambox-lms`) are OIDC client identifiers. They are not Application slugs (`csrm`, `lms`, `lms-application-slugs.md`). This record maps one to the other explicitly and never renames a client.

## Affected workstreams

- **csrm**: CSRM deployments set `KEYCLOAK_TOKEN_CLIENT_ID=idambox-csrm` today. That keeps working unchanged through the legacy fallback, and CSRM tokens become bound to `csrm` routes. The web keeps sending its token in `x-csrm-identity-token`.
- **lms**: needs the `idambox-lms` client accepted and bound to `lms` routes. The LMS web (Phase 2/5, `packages/web-auth` and `packages/strapi-client`) uses the same header.
- **iam**: SCIM uses source bearer tokens (`apps/backend/src/middlewares/scim-boundary.ts`), not Keycloak access tokens, so it is unaffected. The IAM live gates and the midPoint journey use the current single-client configuration and call `createAccessTokenVerifier({ issuer, clientId, requestTimeoutMs })` directly (`docker/midpoint/e2e/journey-access.mjs`, `apps/backend/tests/helpers/iam-live-keycloak-gate.ts`). That export keeps its signature and behavior (see "Compatibility").

## Current evidence

| Evidence | Consequence |
| --- | --- |
| `apps/backend/src/keycloak/token-verification-config.ts`: off unless `IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION=true`; when on, requires `KEYCLOAK_ISSUER` and `KEYCLOAK_TOKEN_CLIENT_ID`; errors name the variable only | The configuration contract must extend while keeping these properties. |
| `apps/backend/src/keycloak/access-token-verifier.ts`: `jwtVerify` with `audience: clientId`, RS256, issuer, `exp`/`sub` required, 5 s tolerance; then `typ === "Bearer"`, `azp === clientId`, nonempty `sub`; returns `sub` | Keep every check; widen audience and azp to the accepted list; return the client too. |
| `apps/backend/src/middlewares/csrm-keycloak-identity.ts`: header `x-csrm-identity-token`; matches `sub` to one active user by `externalSubject`; sets `state.idamboxUser = { documentId }`; fails closed and logs the error name only | Add the bound client to state; leave the rest unchanged. |
| `docker/keycloak/import/idambox-realm.json`: clients `idambox-csrm` (confidential, default scopes include `basic`, `oidc-audience-mapper` adding `idambox-csrm`, local-only secret documented in `docker/README.md`) and `idambox-strapi-admin` | `idambox-lms` is added the same way. |
| Configuration documentation: `apps/backend/.env.example` (`KEYCLOAK_TOKEN_CLIENT_ID=idambox-csrm`), `apps/backend/README.md`, `docs/configuration/configuration.md`, `docker/README.md`, ADR 0004 | Each must describe the new variables and the fallback. |

## Proposed delta

### Configuration (read only while `IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION=true`)

| Variable | Format | Rules |
| --- | --- | --- |
| `KEYCLOAK_TOKEN_CLIENT_IDS` | Comma-separated client ids, for example `idambox-csrm,idambox-lms` | Each entry is trimmed. Rejected: empty entries, duplicates, inner whitespace, characters outside `[A-Za-z0-9._-]`, entries over 255 characters, an empty list. |
| `KEYCLOAK_TOKEN_CLIENT_APPLICATIONS` | JSON object mapping client id to Application slug, for example `{"idambox-csrm":"csrm","idambox-lms":"lms"}` | Must parse as a plain object with string values. Its key set must equal the `KEYCLOAK_TOKEN_CLIENT_IDS` set exactly (no unmapped client, no extra key). Each value must be a known human application slug (`csrm`, `lms`; `iam` refused). Several clients may map to one application; one client maps to exactly one application. |
| `KEYCLOAK_TOKEN_CLIENT_ID` | Single client id (existing) | Deprecated single-client form, kept for compatibility. |

Precedence and conflicts (configuration errors stop the boot and name the variable, never a value):

1. If `KEYCLOAK_TOKEN_CLIENT_IDS` is set and nonempty, it wins, and `KEYCLOAK_TOKEN_CLIENT_APPLICATIONS` is required.
2. If both `KEYCLOAK_TOKEN_CLIENT_IDS` and `KEYCLOAK_TOKEN_CLIENT_ID` are set, the single id must be a member of the list, or the boot fails. If it is a member, a deprecation warning is logged (variable names only).
3. **Legacy fallback:** if only `KEYCLOAK_TOKEN_CLIENT_ID` is set, the accepted list is that one id and the mapping is `{ <that id>: "csrm" }`. Every existing deployment is a CSRM deployment, so this preserves today's behavior exactly.
4. `KEYCLOAK_TOKEN_CLIENT_APPLICATIONS` without `KEYCLOAK_TOKEN_CLIENT_IDS` is an error.
5. With verification off, none of these variables is read (unchanged).

### Verification

All of ADR 0004's checks stay: RS256 only, exact `iss`, `exp`/`nbf` with 5 s tolerance, `typ: "Bearer"`, nonempty `sub`. Changed:

- `jwtVerify` receives `audience: <accepted list>`, which passes when `aud` contains any accepted client.
- `azp` must be a string, must be in the accepted list, and must itself appear in `aud`. A token whose `aud` names one accepted client while `azp` names another is rejected.
- A missing `azp` is rejected.
- The verifier resolves `{ subject, clientId: azp, application: mapping[azp] }`.

### Identity state and binding

- The middleware still sets `state.idamboxUser = { documentId }` only for an active matched user. It additionally sets `state.idamboxClient = { clientId, application }`, server-set only and never from request input.
- The grant gate (`global::idambox-function-api`, and the CSRM composite in `lms-route-policy-inventory.md`) refuses with the existing 403 when `state.idamboxClient` exists and `state.idamboxClient.application` differs from the route's application. A query parameter or unsigned claim cannot establish or change the binding (`lms-effective-access.md`).
- The development identity bridge (`x-csrm-dev-identity`) keeps its guards and resolution. It binds the request explicitly to `csrm` (`state.idamboxClient = { clientId: null, application: "csrm" }`, set by the server, plan 01-08). Only test-only configuration that no caller controls, unavailable in production, may bind another application. The bridge stays ignored while verification is on (ADR 0004 "Mutually exclusive identity paths").

### Transport (unchanged, ADR 0004)

- The caller's access token travels in `x-csrm-identity-token`. `Authorization` stays with the users-permissions API token required by `content-api-token`. LMS uses the same two headers. The header name keeps its CSRM prefix; renaming it would change ADR 0004's transport and is out of scope (recorded as naming debt).

### Realm (`docker/keycloak/import/idambox-realm.json`, local development only)

Add a confidential client `idambox-lms` mirroring `idambox-csrm`: standard flow, the `basic` default scope (so `sub` is present), and an `oidc-audience-mapper` with `included.client.audience: idambox-lms`. Its redirect and web origins use the LMS development port, which D-28 fixes as the next free port after CSRM's; plan 01-09 picks the exact value. It has a local-only secret documented in `docker/README.md` under the same convention as `idambox-csrm-local-secret`, never reused outside local development. No production secret is committed.

## Defaults and backfill

None. This is configuration only. Committed defaults keep `IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION` false (P1-24).

## Migration order

Plan 01-09, after the policy split (01-08) provides the route application. A deployment that wants LMS sets the two new variables. A CSRM-only deployment changes nothing.

## Compatibility

- Existing configuration (`KEYCLOAK_TOKEN_CLIENT_ID=idambox-csrm`) produces exactly today's accepted tokens, now bound to `csrm`.
- `createAccessTokenVerifier(config)` keeps its exported signature (`{ issuer, clientId, requestTimeoutMs }`) and its `Promise<string>` result for the IAM live gate and the midPoint journey. The application-aware verifier is a new export used by the middleware. Plan 01-09 may migrate those callers only if it adds their files to its scope through a revised plan; this record does not require that.
- Tests that build the single-client configuration (`apps/backend/tests/keycloak-identity.unit.test.ts`, `keycloak-identity.integration.test.ts`, `helpers/strapi-http-harness.ts`) keep passing through the fallback.

## Failure and rollback

- A configuration error stops the boot naming the variable, as today. A rejected token leaves the identity unset (403), as today.
- Rollback: remove the two new variables (fallback) or roll back the code. No data is involved.

## Required verification after approval

- Unit tests: the parsing matrix (valid lists, every invalid form, key-set mismatch, unknown or `iam` slug, precedence, conflict, fallback, verification off), with every message naming only the variable.
- Signed-token tests against the fake Keycloak server, with no live Keycloak: a csrm token on a csrm route is allowed; a csrm token on an lms test route and an lms token on a csrm route are both 403; `aud` without the `azp` client is rejected; unknown `azp`, missing `azp`, ID token (`typ: ID`), wrong issuer and expired tokens are rejected; a multi-audience token is bound by `azp`.
- The realm import parses, and the `idambox-lms` client has `basic` and the audience mapper (static check).
- The existing `keycloak-identity.*` tests and the IAM live-gate helpers compile and pass unchanged.

## Exact affected files

- `apps/backend/src/keycloak/token-verification-config.ts`
- `apps/backend/src/keycloak/access-token-verifier.ts`
- `apps/backend/src/middlewares/csrm-keycloak-identity.ts`
- `apps/backend/src/middlewares/csrm-development-identity.ts` (explicit `csrm` binding)
- `apps/backend/src/policies/idambox-function-api.ts` (binding check)
- `docker/keycloak/import/idambox-realm.json`
- `apps/backend/.env.example`, `apps/backend/README.md`, `docs/configuration/configuration.md`, `docker/README.md` (configuration documentation)
- `docs/adr/0004-strapi-verifies-keycloak-access-tokens.md` (amendment: audience list, `azp` mapping, binding)
- `apps/backend/tests/lms-token-binding.unit.test.ts`, `apps/backend/tests/lms-token-binding.integration.test.ts` (new)
