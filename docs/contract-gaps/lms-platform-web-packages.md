# Shared web package and identity transport contracts

Affected workstreams: **csrm, lms, iam** (identity/verifier and SCIM isolation). Status: **PROPOSED; pending whole-batch approval**.

## Workspace, exports, dependencies and checks

Add `packages/*` to existing pnpm workspace without changing app globs, overrides, allowBuilds or version pins. All packages private, strict TypeScript, explicit exports; packages must not import apps, consumer aliases/generated schemas, or another application's dependency tree. CSRM uses workspace:* links and thin compatible adapters. No frontend API facade or page fetch is introduced. Build/typecheck/lint/test scripts must actually invoke their scoped checks.

- @idambox/typescript-config exports `./base.json` and `./nextjs.json`; base strict/noImplicitAny, Next-specific settings opt-in. No app-wide rewrite.
- @idambox/eslint-config exports `.` shared boundary configuration and `./semantic-styles` rule. Dependency-free invoked checker initially; current CSRM lint is Next typegen+tsc, not an existing lint runtime. No new parser/runtime installation is approved. Direct package dependency upgrades or any new runtime need separate provenance review.
- @idambox/web-auth exports `.`/`./oidc`/`./return-to`/`./proxy-refresh` from corresponding src modules. Auth/session implementations server-only; safe-return utility has no credential access. Use next-auth 5.0.0-beta.32, Next 16.3.6 and React 19.2.4 as compatible peer requirements, server-only 0.0.1 direct where imported; TypeScript 5.9.3 and Vitest 4.1.11 direct development tools. Reuse existing token transport and inject application/client/issuer/routes/clock/identity adapter. Preserve eight-hour encrypted JWT cookies, secure names/chunking/deletion, 60-second refresh margin including equality, refresh failure cleanup, lazy configuration and secret-free browser sessions. Keep attested development identity, app CSP/body/nonce and literal proxy matcher local. Tests traverse callbacks and forwarded/refreshed cookies; package-local Vitest discovers src tests and handles server-only explicitly.
- @idambox/strapi-client exports `.` server-only client constructor. Direct openapi-fetch 0.17.0 and server-only 0.0.1, development TypeScript 5.9.3/Vitest 4.1.11; no consumer schema dependency. Inject generated schema type, async per-request identity headers, fetch and validated HTTP(S) REST base (no credentials/query/fragment). Keep CSRM conflict/import/export/attachment decoding and operations local. Test two schemas, parallel users, serialization and missing identity; no mutable global credential state.
- @idambox/design-tokens exports `./semantic.css`, `./bproton.css`, `./edbright.css` and `./theme` resolver. No application dependency. Existing Tailwind v4 4.3.3 mapping, Node tests for selector/equality/config. **Direct fixture development dependencies @playwright/test 1.58.2 and @axe-core/playwright 4.11.0** are approved using the current pins, with explicit package test scripts and lock entries. Never import CSRM node_modules.

## Identity and content-API authentication contract

Operator vanbui directs Option A on 2026-10-23, pending whole-batch approval: every human web application sends only the user's Keycloak access token as `Authorization: Bearer <token>`. The content-API strategy is named **idambox-keycloak**, registered in register() before routes. It reads the bearer and reuses createApplicationAccessTokenVerifier: RS256, issuer, exp/nbf/time, typ Bearer, audiences from KEYCLOAK_TOKEN_CLIENT_IDS, accepted azp mapping and exactly one active user matching externalSubject. It produces trusted idamboxUser/idamboxClient state once. Coordinate existing identity middleware so it never clears/overrides that binding; remove x-csrm-identity-token from the contract and implementation.

Replace **88 content-api-token route settings in 20 files** (enumerated below) with this per-route named strategy, avoiding users-permissions JWT clashes. This applies to CSRM and shared human routes; no LMS endpoint is added. /me/access uses the same strategy for csrm and lms with existing strict application parsing/default csrm, replacing the old LMS-only strategy and application=lms authentication restriction. Application binding comes only from verified azp, never query or headers. A CSRM token is refused on LMS routes and vice versa under D-06 even if the same user holds both grants; app-enabled, function-api and record-scope checks remain unchanged. SCIM source credentials cannot become human identity.

CSRM stops sending/requiring CSRM_API_TOKEN. The development bridge x-csrm-dev-identity retains its existing attestation, csrm binding and mutual exclusion with verification and fails closed outside the allowed development runtime. The strategy admits its trusted state only under those same guards, so tests/E2E without Keycloak need no static token or remote service. All tracked provisioning/token-verification/web-sign-in flags stay false; enabled tests inject isolated configuration. Shared backend and web impact belongs to the **csrm** workstream as well as lms/iam: preserve user-visible behavior, authorization matrix and tests. Adapt transport, identity and E2E expectations without weakening security assertions. Remove CSRM_API_TOKEN from `apps/csrm/.env.local.example` only in implementing plan 02-07, not in this batch; it is the sole currently matching tracked example. Other example changes discovered later require coverage amendment.

## Separately enumerated specification and ADR delta

`docs/references/specification.json` gains **idamboxKeycloakBearer** `{type:"http",scheme:"bearer",bearerFormat:"JWT"}` as the single human-application security scheme. All affected existing human operations use `{idamboxKeycloakBearer:[]}`; no header apiKey scheme, static-token conjunction or LMS-only alternative. Keep scimSourceBearer and SCIM operation security unchanged. Remove the old identity header from contract prose/parameters. No new job/mail/storage API, LMS endpoint or response schema. Contract tests enumerate human operations and compare SCIM security before/after; token binding, grants and record scope remain runtime obligations.

Plan 02-07 amends ADR 0004 with these dated operator directions, superseding its **Replace the API token** rejection: explicitly selecting idambox-keycloak per route avoids the users-permissions clash. Existing verification guarantees remain. Update backend/local realm and CSRM documentation/tests, middleware registration and the Playwright development environment so no static-token prerequisite remains. Before generation preserve CSRM generated schema bytes/digest, regenerate through api:generate, prove expected security-only byte equality and run api:check. Any genuine generated type change returns to amended review before claiming parity; no weakened check or implicit tooling delta.

## Tokens, fonts, theme and lint contract

Operator vanbui directs fallback typography on 2026-10-23; this is not approval. Before any token input changes, plan 02-02 supplies a real frozen screenshot baseline: mobile 375x812 and desktop 1440x900, actors/routes/states, fonts, browser/version/device scale/readiness, fixed masks and both OS color preferences. No token files are created by this plan. BProton complete computed values, font loading/fallback order, geometry/radii and current light color-scheme/cascade stay identical under html[data-theme=bproton]. Tailwind semantic mapping shared. CSRM explicitly sets that html theme. EdBright reads `$LMS_SOURCE/apps/web/src/app/globals.css`; preserve source values (including primary oklch(0.6442 0.1663 152.76)) through documented semantic aliases, not raw feature palettes. `resolveLmsTheme(IDAMBOX_LMS_THEME)` accepts edbright|bproton only, default edbright; build-time only, no picker or apps/lms scaffold.

EdBright uses the documented sans stack `ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`; no Linotte asset is copied, referenced or manifested. No source font wiring or font manifest is produced. Preserve BProton typography unchanged. Root `LICENSE`, added at `afce3c60`, covers EdBright Portal source through Dylan Bui's authorisation to BProton Pty Ltd and clears code porting; source font assets remain excluded by direction.

Semantic-style checker scans feature code/class-building helpers in both app roots (records LMS absent if absent), rejects raw palette classes, arbitrary color values and hex. Exact raw-value exemptions only packages/design-tokens/bproton.css and edbright.css as theme definitions; semantic.css may contain mappings, not arbitrary feature colors. Any existing non-feature exception needs an exact documented path/reason and unchanged visual proof; no broad feature exclusion. Use positive semantic and negative synthetic fixtures; do not recolor CSRM to satisfy lint.

Dedicated fixture paths: packages/design-tokens/fixtures/playwright.config.ts, serve.mjs, themes.html, theme.spec.ts, plus package.json and pnpm-lock.yaml. testDir fixture directory, testMatch theme.spec.ts, forbidOnly, one worker, frozen browser settings, loopback 3419, reuseExistingServer false. Server allowlists fixture/CSS only, rejects traversal/arbitrary reads, correct MIME, never executes source. Output run-isolated inside repository. Test both themes at both widths, fonts.ready/computed fallback stack/typography, semantic contrast and axe. Static --list discovers four theme/width combinations without a browser; real browser run belongs to orchestrator. Source contrast conflicts require explicit amended approval, not silent color changes.

## Migration, restart, rollback, compatibility and tests

Workspace additions and adapters are staged serially; baseline precedes token edits, unchanged after/diff evidence precedes any eventual token commit. Preserve images and predeclared masks; no rebaseline/threshold relaxation. Rollback reverses package imports/config together and restores compatible auth strategies/route configuration and web transport together for both applications; an old mixed credential contract cannot be deployed against the new route strategy; no persisted data is migrated. Restart/build tests prove explicit exports and strict second-consumer resolution, boundary/lint fixtures, auth refresh/cookies, transport parallel/schema isolation and preserved CSRM tests. Production build/browser/axe/screenshot evidence and standing gate remain pending. Tracked provisioning/token-verification/web-sign-in flags stay false. ADR 0009 stays Proposed until actual evidence supports acceptance.

## Exact affected paths by implementation plan

Proposed scope only; no implementation changes occur here. Paths are bound by the pending manifest, with overlapping paths covered in every owning plan.

### 02-03

- `pnpm-workspace.yaml`
- `packages/typescript-config/package.json`
- `packages/typescript-config/base.json`
- `packages/typescript-config/nextjs.json`
- `scripts/lms/workspace-packages.test.mjs`
- `packages/eslint-config/package.json`
- `packages/eslint-config/index.mjs`
- `packages/eslint-config/README.md`
- `scripts/lms/check-package-boundaries.mjs`
- `scripts/lms/check-package-boundaries.test.mjs`

### 02-04

- `packages/web-auth/package.json`
- `packages/web-auth/tsconfig.json`
- `packages/web-auth/src/oidc.ts`
- `packages/web-auth/src/oidc.test.ts`
- `packages/web-auth/vitest.config.ts`
- `packages/web-auth/src/return-to.ts`
- `packages/web-auth/src/return-to.test.ts`
- `packages/web-auth/src/index.ts`
- `packages/web-auth/README.md`

### 02-05

- `packages/web-auth/src/proxy-refresh.ts`
- `packages/web-auth/src/proxy-refresh.test.ts`
- `apps/csrm/src/lib/auth/oidc-session-refresh.ts`
- `apps/csrm/proxy.ts`
- `apps/csrm/package.json`
- `apps/csrm/src/lib/auth/oidc-auth-options.ts`
- `apps/csrm/src/lib/auth/return-to.ts`
- `apps/csrm/src/lib/auth/oidc-auth.ts`
- `apps/csrm/src/lib/auth/oidc-configuration.ts`
- `pnpm-lock.yaml`

### 02-06

- `packages/strapi-client/package.json`
- `packages/strapi-client/tsconfig.json`
- `packages/strapi-client/src/client.ts`
- `packages/strapi-client/src/client.test.ts`
- `packages/strapi-client/vitest.config.ts`
- `packages/strapi-client/src/schema-fixture.test-d.ts`
- `apps/csrm/src/lib/api/transport/server-client.ts`
- `apps/csrm/package.json`
- `pnpm-lock.yaml`

### 02-07

- `apps/backend/src/platform/keycloak-auth-strategy.ts`
- `apps/backend/src/index.ts`
- `apps/backend/src/api/csrm-current-user/routes/access.ts`
- `apps/backend/tests/lms-transport-identity.unit.test.ts`
- `apps/backend/tests/lms-transport-identity.integration.test.ts`
- `docs/references/specification.json`
- `apps/csrm/src/lib/api/generated/schema.d.ts`
- `docs/adr/0004-strapi-verifies-keycloak-access-tokens.md`
- `apps/backend/tests/lms-transport-contract.unit.test.ts`
- `apps/backend/src/api/csrm-assessment/routes/csrm-assessment.ts`
- `apps/backend/src/api/csrm-information-asset/routes/selected.ts`
- `apps/backend/src/api/csrm-assessment/routes/risk-proposals.ts`
- `apps/backend/src/api/csrm-control-implementation/routes/csrm-control-implementation.ts`
- `apps/backend/src/api/csrm-request-attachment/routes/request-attachments.ts`
- `apps/backend/src/api/csrm-assessment-request/routes/my-requests.ts`
- `apps/backend/src/api/csrm-ai-run/routes/ai-runs.ts`
- `apps/backend/src/api/csrm-analyst-insight/routes/alerts.ts`
- `apps/backend/src/api/csrm-request-note/routes/request-notes.ts`
- `apps/backend/src/api/csrm-assessment-request/routes/my-request-status-summary.ts`
- `apps/backend/src/api/csrm-analyst-insight/routes/dashboard.ts`
- `apps/backend/src/api/csrm-assessment-request/routes/request-assignment.ts`
- `apps/backend/src/api/csrm-risk/routes/risk-curation.ts`
- `apps/backend/src/api/csrm-assessment-request/routes/csrm-assessment-request.ts`
- `apps/backend/src/api/csrm-analyst-insight/routes/reports.ts`
- `apps/backend/src/api/csrm-risk/routes/csrm-risk.ts`
- `apps/backend/src/api/csrm-administration/routes/csrm-administration.ts`
- `apps/backend/src/api/csrm-questionnaire/routes/csrm-questionnaire.ts`
- `apps/backend/src/api/csrm-information-system/routes/selected.ts`
- `apps/backend/src/middlewares/csrm-keycloak-identity.ts`
- `apps/csrm/src/lib/api/transport/server-client.ts`
- `apps/csrm/src/lib/api/transport/server-client.test.ts`
- `apps/csrm/src/lib/api/transport/server-client-oidc.test.ts`
- `apps/csrm/e2e/production-hardening.spec.ts`
- `apps/backend/tests/lms-token-binding.integration.test.ts`
- `apps/backend/tests/iam-scim-auth.unit.test.ts`
- `apps/backend/tests/iam-scim-auth.integration.test.ts`
- `apps/backend/tests/iam-scim-routes.integration.test.ts`
- `apps/backend/tests/iam-scim-boundary.unit.test.ts`
- `apps/backend/tests/iam-scim-security.integration.test.ts`
- `apps/backend/tests/lms-effective-access.integration.test.ts`
- `apps/backend/tests/keycloak-identity.integration.test.ts`
- `apps/backend/tests/helpers/iam-live-scim-gate.ts`
- `apps/backend/tests/helpers/iam-live-keycloak-gate.ts`
- `apps/csrm/.env.local.example`
- `apps/backend/README.md`
- `docker/README.md`
- `apps/backend/config/middlewares.ts`
- `apps/backend/tests/keycloak-identity.unit.test.ts`
- `apps/csrm/playwright.config.ts`
- `apps/csrm/README.md`

### 02-08

- `packages/design-tokens/package.json`
- `packages/design-tokens/bproton.css`
- `packages/design-tokens/semantic.css`
- `apps/csrm/app/globals.css`
- `apps/csrm/app/layout.tsx`
- `packages/design-tokens/edbright.css`
- `packages/design-tokens/theme.mjs`
- `packages/design-tokens/theme.test.mjs`
- `apps/csrm/package.json`
- `pnpm-lock.yaml`
- `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-VISUAL-COMPARISON.md`

### 02-09

- `packages/eslint-config/semantic-styles.mjs`
- `packages/eslint-config/semantic-styles.test.mjs`
- `scripts/lms/check-semantic-styles.mjs`
- `apps/csrm/package.json`
- `packages/design-tokens/package.json`
- `packages/design-tokens/fixtures/themes.html`
- `packages/design-tokens/fixtures/theme.spec.ts`
- `packages/design-tokens/README.md`
- `packages/design-tokens/fixtures/playwright.config.ts`
- `packages/design-tokens/fixtures/serve.mjs`
- `pnpm-lock.yaml`

### 02-18

- `scripts/lms/verify-phase2-evidence.mjs`
- `scripts/lms/verify-phase2-evidence.test.mjs`
- `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-EVIDENCE.md`
- `docs/adr/0008-platform-job-runner-instead-of-pg-boss.md`
- `docs/adr/0009-swappable-design-tokens.md`

## Amendment 1 — additional affected paths (operator vanbui approved 2026-10-23)

Admitted by `docs/contract-gaps/lms-platform-packages-amendment-1.md`. The approved behaviour above is unchanged; these files are the ones that behaviour already requires.

### 02-07

- `packages/web-auth/package.json`
- `apps/csrm/src/lib/auth/return-to.ts`

### 02-09

- `packages/eslint-config/package.json`
