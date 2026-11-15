# LMS platform authorization: application enablement flags

**Status:** Pending approval (whole-batch checkpoint, see `docs/contract-gaps/lms-platform-authorization-approval.md`)
**Date:** 2026-10-21
**Workstream:** lms, Phase 1 (prepared in plan 01-02; implemented in plan 01-04)
**Decision record:** `01-CONTEXT.md` P1-16, P1-17; D-02, D-28; ADR 0007 decision 1; plan 01-04 ("expanding shared config scope requires updated approval")
**Evidence revision:** `fff4131fad29a0d095dc80bb6f5f06c3b5aca19b`

## Why this record joins the batch

01-02's inventory found that the flag normalization in plan 01-04 changes shared configuration that every workstream's deployment reads: new environment variables, a new global policy, and a changed precedence for the existing CSRM flag. Plan 01-02 requires any newly discovered shared delta to join this same approval batch, and plan 01-04 requires approved coverage for its configuration documentation. No content type or OpenAPI operation changes here.

## Affected workstreams

- **csrm**: today `csrmAppIsEnabled=true` (exact, case-sensitive) enables CSRM routes. It keeps working as a deprecated alias. `IDAMBOX_APP_CSRM_ENABLED`, when explicitly set, takes precedence.
- **lms**: `IDAMBOX_APP_LMS_ENABLED` defaults off. It gates LMS routes, workers and grant loading. `IDAMBOX_SEED_LMS` stays a separate seed switch (D-02).
- **iam**: no flag is added for `iam` in Phase 1. IAM's SCIM routes keep their own existing configuration. `iam` is a known application in the registry and is always enabled for grant loading, because its service grant must keep working. Adding `IDAMBOX_APP_IAM_ENABLED` would change IAM deployment behavior and needs the `iam` workstream's plan.

## Current evidence

| Evidence | Consequence |
| --- | --- |
| `apps/backend/src/csrm/config.ts`: `isCsrmAppEnabled() = process.env.csrmAppIsEnabled === "true"` | The alias semantics to preserve are exact `"true"`; anything else is off. |
| `apps/backend/src/policies/csrm-app-enabled.ts`: 403 `CSRM application behavior is disabled. Set csrmAppIsEnabled=true to enable CSRM routes.` | The CSRM route gate and its message. |
| Set or documented in `apps/backend/.env.example`, `docs/configuration/configuration.md` ("`csrmAppIsEnabled` — CSRM routes — Enabled only by exact true"), `apps/backend/tests/helpers/strapi-http-harness.ts`, `apps/backend/tests/helpers/iam-live-keycloak-gate.ts`, `apps/csrm/playwright.config.ts`, `docker/midpoint/e2e/journey.test.mjs`, `scripts/verify-csrm-*.mjs` | Every existing environment sets only the alias, so the fallback must reproduce it exactly. |
| Seeds are gated by `IDAMBOX_SEED_CORE`, `IDAMBOX_SEED_CSRM`, `IDAMBOX_SEED_IAM` (`apps/backend/src/index.ts`) | Seed switches stay independent. |

## Proposed delta

### Variables

| Variable | Values | Default when absent |
| --- | --- | --- |
| `IDAMBOX_APP_CSRM_ENABLED` | exactly `true` or `false` | Absent: the alias decides. |
| `IDAMBOX_APP_LMS_ENABLED` | exactly `true` or `false` | `false`. |
| `csrmAppIsEnabled` (deprecated alias) | exact `true` enables; anything else is off (unchanged) | Off. |

Rules:

1. If `IDAMBOX_APP_CSRM_ENABLED` is present, it alone decides CSRM. When it disagrees with the alias, a warning names both variables, never their values.
2. A present but empty or malformed `IDAMBOX_APP_<APP>_ENABLED` (anything other than exact `true`/`false`) is a configuration error that stops the boot. It never silently enables.
3. If `IDAMBOX_APP_CSRM_ENABLED` is absent, the alias reproduces today's behavior exactly.
4. Unknown applications are refused by the registry. A policy config naming an unknown application fails at boot (route registration) rather than at request time.

### Registry and policy

- One parser (`apps/backend/src/platform/application-config.ts`) for the known applications `csrm`, `lms` and `iam` (`iam` always enabled, not configurable in Phase 1), using the canonical slugs of `lms-application-slugs.md`.
- `global::idambox-app-enabled` with config `{ application }`. `global::csrm-app-enabled` stays as a compatibility wrapper equivalent to `{ application: "csrm" }`, keeping its 403 message unchanged.
- One reserved config value, `application: "requested"`, is accepted only on the platform route `GET /api/v1/me/access`. It checks the application selected by that route's validated `application` query (default `csrm`) (`lms-effective-access.md`, `lms-route-policy-inventory.md`). On any other route it is a registration error.
- An application is **usable for grant loading** only when it is enabled **and** its Application row exists with `applicationStatus: active`. A disabled, unknown or inactive application yields no grants (P1-18).

### Behavior gated (D-02, P1-17)

Routes, seeding (future LMS seeds require both `IDAMBOX_SEED_LMS=true` and LMS enabled), workers and grant loading. **Content types stay registered whatever the flags say.** This record never unregisters a production content type.

### Documentation

`docs/configuration/configuration.md`, `apps/backend/.env.example` and `apps/backend/README.md` describe the new variables, precedence, the alias's deprecation and the boot error on malformed values.

## Defaults and backfill

None. This is configuration only. LMS defaults off, and CSRM keeps whatever its environment says today.

## Migration order

Plan 01-04, before app-scoped loading (01-06) consumes the registry.

## Compatibility

Every existing environment sets only `csrmAppIsEnabled`, so behavior is identical. The CSRM 403 message is unchanged. Test harnesses that set the alias keep working. The registry's `iam` entry keeps the IAM service grant loading unconditionally.

## Failure and rollback

A malformed new flag stops the boot naming the variable. Rollback means removing the new variables (the alias decides) or rolling back the code. No data is involved.

## Required verification after approval

Unit tests: precedence, conflict warning, absence, malformed and empty values (boot error), LMS default off, unknown application refused, an inactive Application row makes the application unusable. Integration: a disabled test-only route is refused, CSRM routes are unchanged under the alias alone, and production content-type registrations are identical with every flag combination.

## Exact affected files

- `apps/backend/src/platform/application-config.ts` (new)
- `apps/backend/src/policies/idambox-app-enabled.ts` (new)
- `apps/backend/src/policies/csrm-app-enabled.ts`, `apps/backend/src/csrm/config.ts`
- `apps/backend/src/index.ts`
- `apps/backend/.env.example`, `apps/backend/README.md`, `docs/configuration/configuration.md`
- `apps/backend/tests/lms-application-flags.unit.test.ts` (new)

## Amendment: alias retired (2026-11-14)

The deprecated `csrmAppIsEnabled` alias is retired; `IDAMBOX_APP_CSRM_ENABLED` is the only CSRM flag and CSRM is off when it is absent. The old name is no longer read. If it is still set, to any value, the boot stops with `csrmAppIsEnabled was renamed to IDAMBOX_APP_CSRM_ENABLED; ...`, so an environment that only set the old name fails loudly instead of silently losing CSRM. The disagreement warning is gone with the alias. The CSRM 403 message now names `IDAMBOX_APP_CSRM_ENABLED`. Every tracked harness, script, Playwright and Docker configuration sets the new name. Deployed and local `.env` files must rename the variable before upgrading.
