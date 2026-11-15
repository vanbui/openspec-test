---
phase: 02-shared-platform-packages-and-the-job-runner
plan: "07"
status: complete
completed: 2026-10-23
---

# 02-07 Summary — one Keycloak bearer for every application

Workstreams affected: **csrm** (shared backend authentication, CSRM transport and E2E environment), **lms**, **iam** (SCIM unchanged).

## What changed

- **Strategy** (`apps/backend/src/platform/keycloak-auth-strategy.ts`, registered in `register()`): the `idambox-keycloak` content-API strategy clears any pre-set identity, verifies the `Authorization` bearer with the existing application verifier (RS256, exact issuer, time, `typ` Bearer, audiences from `KEYCLOAK_TOKEN_CLIENT_IDS`, `azp` mapped to one application) and binds exactly one active IdamBox User by `externalSubject`. Without a bearer it re-runs the guarded CSRM development bridge (`x-csrm-dev-identity`), whose attestation and fail-closed checks are unchanged. The two global identity middlewares no longer run; `csrm-keycloak-identity` keeps only its resolver. A verifier result without a client binding now binds no application (orchestrator review fix; it had defaulted to `csrm`).
- **Refusals** (settled in review, matching the previous behaviour and ADR 0004): no credential is 401; any presented credential that does not resolve is refused by the strategy itself with the route application's `<APP> FunctionAPI access is denied.` 403, so no route relies on its policies to catch it.
- **Routes:** all 88 named settings in the 20 enumerated files select `idambox-keycloak`; by operator decision during execution, the five actions of the `csrm-assessment-request` core router (which CSRM's request service calls) select it too. `/me/access` serves `csrm` and `lms` through it. SCIM routes are untouched. `docs/references/served-operations.json` was regenerated through its guarded generator (strategy names, and the five core-route entries from `null` to the strategy).
- **CSRM transport:** `createStrapiClient` comes from `@idambox/strapi-client`; per request it sends only `Authorization: Bearer <user token>` in OIDC mode or `x-csrm-dev-identity` in the attested development mode, and nothing otherwise. `CSRM_API_TOKEN` and `x-csrm-identity-token` are gone. `@idambox/web-auth` gains the `./return-to` and `./proxy-refresh` subpath exports; CSRM's `return-to.ts` wraps the package (removing the 02-05 duplicate).
- **Tests:** the authorization harness presents fixture identities as bearer credentials through an injected verifier, so production parsing, active-subject lookup and application binding run for every matrix request; no test-only header or pre-set state is accepted by production code. New: `lms-transport-identity.unit/integration`, `lms-transport-contract.unit`.
- **Contract and docs (Task 2):** `idamboxKeycloakBearer` on all 129 human operations, SCIM scheme and operations unchanged, identity header removed; regenerated CSRM types differ by one documentation comment only (declarations identical, checked with comments stripped); `api:check` clean after commit. ADR 0004 records the 2026-10-23 directions. READMEs and `apps/csrm/.env.local.example` drop the static token.

## Commits and observations

- Companion commit (off-surface, listed in amendment 1): authorization fixtures and strategy assertions, risk-curation E2E helper, benchmark runtime/report, midPoint journey scripts, transport docs.
- Task 1: progress observation 11. Task 2: observation 12.

## Operator decisions during execution (recorded in amendment 1)

1. Core router: all five `csrm-assessment-request` actions select the strategy.
2. `apps/backend/.env.example` comment naming the retired header: admitted, but the file is covered by 02-16, so the rewording is deferred to 02-16 rather than opening another review cycle.

## Results before the gate

- Strategy and identity unit suites: 44 / 44. Contract unit: 4 / 4.
- Integration (12 files: authorization, matrix, transport identity, token binding, Keycloak identity, effective access, three SCIM suites, attachments): all pass on the final semantics (338 tests; matrix and authorization re-run 215 / 215 after the last change).
- Served-operations inventory check: 13 / 13.
- CSRM: typecheck clean; unit 6,469 / 6,469; `api:check` clean.

## First gate run failed; corrected under amendments 2 and 3

The first standing-gate run at `275d2df2` failed. The backend suite had 5 failures out of 2,682. The CSRM E2E run had 68 failures (180 passed, 40 skipped, 20 did not run).

- **Root cause:** 26 human routes were never moved onto `idambox-keycloak`. They are 24 in `csrm-questionnaire.ts` and two custom routes in `csrm-assessment-request.ts` (review queue, revert-to-draft). They had no `auth` block (so they were not among the 88 `content-api-token` settings) and took their identity from the removed global middleware, so every caller was refused. In CSRM, analysts saw "You don't have access to questionnaire reviews", and the generation and queue journeys failed. The specification already gave all 129 operations the bearer. The targeted pre-gate suites never reached these routes, so this was a gap in the review.
- **Correction (amendment 2, observation 13):** all 26 routes select the strategy with unchanged policies. The inventory has 129 human routes on `idambox-keycloak` and 21 on `source-bearer`. `lms-transport-identity.unit` now fails if any served non-SCIM route is left on the Strapi default. The harness writes a test subject below the Document Service, because the identity write guard refuses that write for a source-owned user. The SCIM lifecycle test compares against the bound row.
- **Off-surface companion (`4ce46a50`):** boot fakes in `ai-run-boot.unit` and `keycloak-provisioning.unit` provide `get('auth').register`. `contract-catalogue.integration` keeps its pinned hash by asserting and then removing the exact 02-07 delta, with the bearer on exactly the served human operations.
- **Amendment 3 (observation 14):** the operator's Windows fix to `scripts/lms/check-package-boundaries.test.mjs` (`5f26e9ac`, a 02-03 file) was restored and re-applied byte for byte, so it is recorded in plan order. That commit carries a co-author trailer, which the zero-attribution rule forbids. History is not rewritten; this is noted for the operator.
- Re-check before the second gate: the five failing backend suites pass (42 / 42 unit, 45 / 45 integration, served operations 12 / 12). Ten of the failed E2E spec files: 114 passed, 0 failed.

## Standing gate (covers 02-06 and 02-07)

Second run at `46107d1a` (the amendment 2 correction; later commits change only the batch record and the shared-config test), on a quiet host with idle sleep blocked:

- Backend: `pnpm --dir apps/backend test` → **2,681 passed, 0 failed, 1 skipped** of 2,682 (2026-10-23 17:13–18:02 AEDT).
- CSRM E2E: `pnpm --dir apps/csrm test:e2e` → **268 passed, 0 failed, 40 skipped** in 43.1 min (18:02–18:45 AEDT), equal to the 02-05 gate.
- Phase 8 performance (same run, desktop, five samples, unchanged spec and budgets): **11 / 11 pass**. Samples: `evidence/02-07-perf-desktop-46107d1a.json`. Delivered JS is within −1 to +5 bytes of 02-05 on every route.

| Route | Actor | JS bytes (median / budget) | Δ vs 02-05 | TTFB ms | LCP ms |
|---|---|---|---|---|---|
| /app | Requestor | 230298 / 300000 | +1 | 14 | 444 |
| /app/requests | Requestor | 261790 / 300000 | +1 | 14 | 160 |
| /app/requests/{documentId} | Requestor | 289454 / 300000 | −1 | 13 | 468 |
| /app/questionnaires/{documentId} | Requestor | 363678 / 500000 | −1 | 14 | 152 |
| /app | Security Analyst | 230298 / 300000 | +1 | 18 | 496 |
| /app/review/assessments/{documentId} | Security Analyst | 412211 / 460000 | +5 | 19 | 460 |
| /app/risks | Security Analyst | 278692 / 300000 | +1 | 23 | 192 |
| /app/risks/{documentId} | Security Analyst | 262478 / 300000 | 0 | 16 | 444 |
| /app/reports/risk-exposure | Security Analyst | 257266 / 300000 | +1 | 16 | 164 |
| /app/admin/controls | Security Analyst | 251999 / 300000 | +1 | 14 | 156 |

Gate: **pass** for 02-06 and 02-07.
