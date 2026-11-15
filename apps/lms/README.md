# LMS Web

The Next.js App Router workspace for IdamBox LMS, the learning management application migrated from the EdBright Portal.

Production data access belongs in server-only feature services that use the Strapi OpenAPI contract. UI navigation and development identities are optimistic UX only; Strapi remains the authorization boundary. Student is the birthright Role; Tutor is granted explicitly (`docs/adr/0010-lms-identity-on-idambox-user-and-keycloak.md`).

Set `LMS_API_BASE_URL` to the Strapi REST base, including its terminal `/api` segment (for example, `http://127.0.0.1:1337/api`). Every request goes to a versioned `/api/v1/` path. Strapi must run with `IDAMBOX_APP_LMS_ENABLED=true` to serve LMS routes, and `IDAMBOX_SEED_LMS=true` loads the LMS capability catalogue and reference data (see `docs/configuration/configuration.md`).

`IDAMBOX_LMS_THEME` selects the theme at build time: `edbright` (default) or `bproton` (`docs/adr/0009-swappable-design-tokens.md`). The theme is compiled in, so changing it needs a rebuild.

## Sign-in modes

The web has two mutually exclusive sign-in modes, chosen by `LMS_AUTH_OIDC_ENABLED` and `LMS_DEV_IDENTITY`. They never run together: `resolveRuntimeMode` (`src/lib/auth/runtime.ts`) is the single predicate that decides which one is active, and it reports the mode unavailable when both flags are on, when either flag is not exactly `true` or `false`, or when the runtime `NODE_ENV` differs from the one the build was compiled for.

### (a) Development identity bridge

`LMS_AUTH_OIDC_ENABLED` false or unset, `LMS_DEV_IDENTITY=true` and `LMS_ENVIRONMENT=development`, as in `.env.example`. `/sign-in` offers the fixture identities in `src/lib/testing/actors.ts` (Student One, Student Two, Tutor One, Tutor Analyst), stores the choice in an `httpOnly` cookie, and sends the corresponding `x-lms-dev-identity` header to Strapi. No Keycloak or static API token is needed. The backend accepts the bridge only with its own development guards (`NODE_ENV=development`, `CSRM_ENVIRONMENT=development`, `CSRM_DEV_IDENTITY=true`, token verification off) and binds callers presenting this header to the `lms` application (`docs/contract-gaps/lms-development-bridge.md`). Strapi must also run with `IDAMBOX_APP_LMS_ENABLED=true` and `IDAMBOX_SEED_LMS=true`, which seeds these fixture people and their LMS Roles. A production build refuses the bridge unless the test runtime carries its attestation, and the isolated fixtures (`no-enrolment`, `tutor-student`) are offered only there. The unit test harness and the Playwright suite both pin both flags off (`vitest.config.ts`, `playwright.config.ts`), so a developer's local override never changes what they exercise.

### (b) Keycloak OIDC (`LMS_AUTH_OIDC_ENABLED=true`)

Local walkthrough:

1. `docker compose up -d` in `docker/`.
2. In `apps/lms/.env.local`, set `LMS_AUTH_OIDC_ENABLED=true` and `LMS_DEV_IDENTITY=false`, keep the `LMS_AUTH_*` lines from `.env.example`, set `LMS_AUTH_KEYCLOAK_SECRET=idambox-lms-local-secret`, and generate `LMS_AUTH_SECRET` (at least 32 characters) with `openssl rand -base64 32`.
3. `pnpm --filter @idambox/lms dev` (port 3001).
4. Run Strapi with `IDAMBOX_APP_LMS_ENABLED=true`, `IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION=true`, `KEYCLOAK_TOKEN_CLIENT_IDS=idambox-csrm,idambox-lms` and `KEYCLOAK_TOKEN_CLIENT_APPLICATIONS={"idambox-csrm":"csrm","idambox-lms":"lms"}` (see `apps/backend/README.md`, "Keycloak access-token verification"), plus `IDAMBOX_SEED_LMS=true`, so the LMS fixture people are linked to their fixed Keycloak ids.
5. Sign in as `lms.student.one` / `student.one` or `lms.student.two` / `student.two` for the Student screens, or `lms.tutor` / `tutor` for the Tutor ones. Strapi verifies the forwarded access token and decides what each person may reach (`docs/adr/0004-strapi-verifies-keycloak-access-tokens.md`).
6. Open the account menu and choose "Sign out", which ends the Keycloak session and returns to `http://localhost:3001`.

If you started `docker/` before the realm gained the `idambox-lms` client and the LMS fixture users, run `docker compose down -v` there once so the realm is re-imported; otherwise sign-in to LMS fails.

`LMS_AUTH_KEYCLOAK_SECRET=idambox-lms-local-secret` is a local-only value from `docker/README.md`. Never reuse it outside local development.

Startup errors to expect: an invalid flag value, or any missing or malformed `LMS_AUTH_*` value, stops sign-in without echoing the value. `LMS_AUTH_KEYCLOAK_ID` must be `idambox-lms`. `LMS_AUTH_URL` must be an origin on port 3001, or an `https` origin on the default port behind a TLS edge; a generic `AUTH_URL` or `NEXTAUTH_URL` must be absent or equal to it. In production, `LMS_AUTH_URL` and `LMS_AUTH_KEYCLOAK_ISSUER` must be `https://`.

In OIDC mode the web sends Strapi the caller's own Keycloak access token only in `Authorization: Bearer <token>` through the backend's `idambox-keycloak` strategy, refreshes that token shortly before it expires (`proxy.ts` persists the refreshed cookie), and takes its navigation capabilities from Strapi's `GET /api/v1/me/access?application=lms`. One Keycloak session signs a person in to both CSRM and LMS.

### (c) Production setup

1. Register a confidential OpenID Connect client `idambox-lms` with the Standard flow and PKCE S256.
2. Callback URL `https://<host>/api/auth/callback/keycloak`, post-logout redirect `https://<host>`.
3. Give the client the `basic` default client scope and an audience mapper adding `idambox-lms` to the access token (the local realm in `docker/keycloak/import/idambox-realm.json` is the reference shape).
4. Supply `LMS_AUTH_URL`, `LMS_AUTH_SECRET`, `LMS_AUTH_KEYCLOAK_ID`, `LMS_AUTH_KEYCLOAK_SECRET` and `LMS_AUTH_KEYCLOAK_ISSUER` from the deployment's secret store, never committed. No static API token is required.
5. Serve over TLS.
6. In Strapi, turn on `IDAMBOX_APP_LMS_ENABLED` and `IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION` against the same issuer, list `idambox-lms` in `KEYCLOAK_TOKEN_CLIENT_IDS` and map it to `lms` in `KEYCLOAK_TOKEN_CLIENT_APPLICATIONS`, and link every IdamBox User to Keycloak through `externalSubject` (Keycloak user provisioning does this). See `docs/adr/0004-strapi-verifies-keycloak-access-tokens.md` and `docs/adr/0010-lms-identity-on-idambox-user-and-keycloak.md`.

The container image is `docker/idambox-lms/Dockerfile`, built with the `edbright` theme (`docker/README.md`).

## Package scope

`@idambox/lms` is the private LMS App Router application, part of the [IdamBox workspace](../../README.md) (see also [README.LMS.md](../../README.LMS.md)). Install workspace dependencies from the repository root rather than installing this package as a published library.

## Usage

From the repository root:

```bash
pnpm --filter @idambox/lms dev
pnpm --filter @idambox/lms build
```

Routes compose feature UI (`src/features`) with server-only typed services. See [Frontend components](../../docs/frontend/components.md), [Architecture](../../docs/architecture/overview.md), [Configuration](../../docs/configuration/configuration.md) and the [migration documents](../../docs/migration/lms/MIGRATION-BRIEF.md).

## Testing

From the repository root:

```bash
pnpm --filter @idambox/lms typecheck
pnpm --filter @idambox/lms lint
pnpm --filter @idambox/lms api:check
pnpm --filter @idambox/lms test
pnpm --filter @idambox/lms test:e2e
```

`lint` also checks that styles use semantic theme tokens. The browser harness builds and starts its own production server on port 3001, with builds and artifacts under `.tmp/`. By default it runs a production smoke with sign-in off; `LMS_E2E_AUTH_MODE=oidc` or `development` runs the isolated protocol and actor fixtures, and `LMS_E2E_REAL_BACKEND=1` (with `oidc`) runs the Student journeys against a real Strapi. Set `IDAMBOX_LMS_THEME` to test the other theme. See [Testing](../../docs/guides/testing.md) for Chromium setup, selected tests and artifact retention.
