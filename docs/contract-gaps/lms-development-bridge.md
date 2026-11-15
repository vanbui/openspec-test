# LMS development identity bridge

Status: implemented at the operator's request; the approval line below is the operator's to add
Date: 2026-11-14
Affected workstreams: csrm, lms (shared `apps/backend`)
Amends: `lms-token-audiences.md` (the bridge paragraph under record 7) and point 9 of `lms-platform-authorization-approval.md`, which deferred LMS local development without Keycloak to "a later record". This is that record. Those approved records and ADR 0004 are left byte-identical; where they say the bridge is CSRM-bound, read this record.

## Gap

The shared development bridge (`apps/backend/src/middlewares/csrm-development-identity.ts`) bound every caller to `csrm`. The LMS grant gate refuses a `csrm` binding (P1-22), so every LMS call under the bridge returned 403 and the LMS web showed "Access unavailable". Running LMS locally required Keycloak.

## Decision

One development header per application web. The server maps the header to the application; no query, body or other header can move the binding.

| Header | Sent by | `state.idamboxClient` |
| --- | --- | --- |
| `x-csrm-dev-identity` | CSRM web | `{ clientId: null, application: "csrm" }` (unchanged) |
| `x-lms-dev-identity` | LMS web | `{ clientId: null, application: "lms" }` |

The header stands in for the Keycloak client a token would name (`azp`), so the bridge keeps the same isolation as tokens:

- A CSRM bridge caller is refused on LMS routes, and an LMS bridge caller on CSRM routes, before grants are read.
- A request carrying both headers binds to neither and is refused (403).
- `GET /api/v1/me/access` still needs `application=lms` from the LMS web; the binding must match the requested application.

Unchanged: the runtime guards (`NODE_ENV=development`, `CSRM_ENVIRONMENT=development`, `CSRM_DEV_IDENTITY=true`), mutual exclusion with `IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION`, the one-active-user lookup by email, the 401/403 rule of ADR 0004, the web runtime guards and attestation, and absence from the public API contract. No new environment variable.

The header value is an unauthenticated email in both cases, so the second header grants nothing the first did not already allow inside the guarded development runtime; it only makes the application binding truthful.

## Running LMS without Keycloak

Backend: `CSRM_DEV_IDENTITY=true`, `CSRM_ENVIRONMENT=development`, `IDAMBOX_APP_LMS_ENABLED=true`, `IDAMBOX_SEED_LMS=true`, token verification off, `pnpm --filter backend develop`. Web: `LMS_DEV_IDENTITY=true`, `LMS_ENVIRONMENT=development`, OIDC off, `pnpm --filter @idambox/lms dev`.

## Tests

- `apps/backend/tests/lms-transport-identity.unit.test.ts`: each header binds its own application under every runtime guard combination; both headers, unknown and inactive people are refused; cross-application bindings are refused before grants are read.
- `apps/backend/tests/lms-token-binding.integration.test.ts`: against a booted Strapi, the LMS header is admitted by the LMS gate and refused by the CSRM composite; the CSRM header keeps the reverse.
- `apps/lms/src/lib/auth/development-adapter.test.ts` and the LMS Playwright fixtures: the web sends `x-lms-dev-identity` only.
