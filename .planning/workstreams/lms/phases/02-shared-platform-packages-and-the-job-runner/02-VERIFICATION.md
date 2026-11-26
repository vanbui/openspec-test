---
phase: 02-shared-platform-packages-and-the-job-runner
verified: 2026-11-04T00:00:00Z
status: human_needed
score: 5/5 success criteria evidenced in execution; operator UAT outstanding
overrides_applied: 0
accepted_exceptions: [PKG-04, P2-12, P2-14, P2-23]
initial_check:
  date: 2026-11-04
  by: operator vanbui
  result: "Initial testing of Strapi and the existing CSRM application returned good results."
uat_outstanding:
  automated: 14
  manual: 9
audit_acknowledged:
  milestone: v1.0
  at: 2026-11-19
  status: human_needed
---

# Phase 2: Shared platform packages and the job runner — Verification Report

**Phase goal:** CSRM and IdamBox LMS share one implementation of web sign-in, Strapi transport, design tokens, background jobs, mail and private files, with CSRM moved onto them unchanged.

**Status:** `human_needed`. All 18 plans have summaries. ADRs 0008 and 0009 are Accepted (operator vanbui, 2026-10-25). `verify-phase2-evidence.mjs --all` passed at `4f868cc4`, with four operator-accepted exceptions. The closing gate (02-17 at `0d0e2989`) recorded backend 3,292 / 0 / 17, CSRM E2E 268 / 0 and Phase 8 11/11. On 2026-11-04 the operator smoke-checked Strapi and the existing CSRM application, and both returned good results. The operator will complete the full UAT below later.

## Observable truths (roadmap success criteria)

| # | Truth | Execution evidence | UAT status |
|---|---|---|---|
| 1 | `packages/*` build with shared TS/ESLint config; CSRM signs in through `@idambox/web-auth` and calls Strapi through `@idambox/strapi-client` with the user's token; CSRM gates unchanged | `02-03`..`02-07-SUMMARY.md` | Automated A1–A5; manual M1 |
| 2 | CSRM reads tokens from `@idambox/design-tokens` with no visual change; EdBright renders under `data-theme="edbright"`; lint rejects raw palette/hex; ADR 0009 Accepted | `02-08`, `02-09-SUMMARY.md`, `02-VISUAL-COMPARISON.md` (zero-tolerance diff accepted cell by cell) | Automated A6, A7; manual M2, M3 |
| 3 | Typed `idambox-job` runs with lease, attempts, backoff, dedupe; failures dead-letter; disabled-application jobs do not run | `02-10`..`02-12-SUMMARY.md` | Automated A8–A10; manual M4 |
| 4 | Keycloak sync runs on the job runner instead of `keycloak-sync-outbox`; ADR 0008 Accepted | `02-13`, `02-14-SUMMARY.md` | Automated A11; manual M5, M6 |
| 5 | A non-CSRM application can send mail through the one platform mailer and store and deliver a private file; CSRM mail and attachments keep working | `02-15`..`02-17-SUMMARY.md` | Automated A12, A13; manual M7, M8 |

## UAT test catalogue

### Automated (repeatable by command)

Backend targeted tests: `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false`, then `node --test apps/backend/.tmp/tests-dist/tests/<NAME>.js`.

| ID | Test | Command / file | Proves |
|---|---|---|---|
| A1 | Workspace packages and boundaries | `node --test scripts/lms/workspace-packages.test.mjs`, `node --test scripts/lms/check-package-boundaries.test.mjs` | Criterion 1 (the first needs its Windows amendment) |
| A2 | Shared auth core | `pnpm --dir packages/web-auth test --maxWorkers=6` | Criterion 1 |
| A3 | CSRM on shared auth and proxy | `pnpm --dir apps/csrm test src/lib/auth --maxWorkers=6` | Criterion 1 |
| A4 | Shared Strapi client and CSRM transport | `pnpm --dir packages/strapi-client test --maxWorkers=6`; `pnpm --dir apps/csrm test src/lib/api/transport --maxWorkers=6` | Criterion 1 |
| A5 | LMS token-only identity seam and cross-client refusals | `lms-transport-identity.integration.test.js` | Criterion 1 and D-06 |
| A6 | Theme package and semantic-style lint | `node --test packages/design-tokens/theme.test.mjs`; `node --test packages/eslint-config/semantic-styles.test.mjs && node scripts/lms/check-semantic-styles.mjs` | Criterion 2 |
| A7 | Isolated theme fixture (both themes) | `pnpm --dir packages/design-tokens exec playwright test` | Criterion 2 |
| A8 | Job schema and boot invariants | `platform-job-schema.integration.test.js`, `platform-job-invariants.integration.test.js` | Criterion 3 |
| A9 | Atomic enqueue/claim and fenced transitions | `platform-job-store.*.test.js`, `platform-job-transitions.*.test.js` | Criterion 3 |
| A10 | Runner dispatch, retry, dead-letter and shutdown | `platform-job-runner.integration.test.js`, `platform-job-lifecycle.integration.test.js` | Criterion 3 |
| A11 | Keycloak sync on the runner | `iam-keycloak-sync.integration.test.js`, `platform-keycloak-bootstrap.integration.test.js` | Criterion 4 |
| A12 | Mailer and Resend-compatible adapter (stub transport) | `platform-mailer.unit.test.js`, `platform-mailer-provider*.test.js` | Criterion 5 |
| A13 | Private storage isolation and delivery | `platform-storage-isolation.integration.test.js`, `platform-storage-delivery.integration.test.js` | Criterion 5 |
| A14 | Standing gate and evidence audit | `pnpm --dir apps/backend test`; CSRM `typecheck`, `test`, `test:e2e`, `api:check`; Phase 8 spec; `node scripts/lms/verify-phase2-evidence.mjs --all` (reports `SURFACE` drift by design after `e3ec73ac`) | All criteria |

### Manual (needs a human, a live stack or an operator decision)

| ID | Test | Steps | Expected |
|---|---|---|---|
| M1 | CSRM live sign-in through the shared package | With the `iam` stack and OIDC on locally, sign in to CSRM, wait past the access-token lifetime, navigate, then sign out | Session refreshes silently; sign-out clears the session; no `CSRM_API_TOKEN` in use |
| M2 | CSRM visual sanity | Browse CSRM at 375 and 1440 px | Looks the same as before Phase 2 (accepted comparison: `02-VISUAL-COMPARISON.md`) |
| M3 | EdBright theme preview | Open the design-tokens fixture with `data-theme="edbright"` | Green primary and fallback fonts; the five contrast pairs are still deferred to Phase 5 criterion 6 |
| M4 | Job inspection in the admin panel | In `http://localhost:1337/admin`, inspect `idambox-job` entries after a user disable | A `iam`/`keycloak-sync` job appears and settles; private fields are visible to admins (recorded operator decision) |
| M5 | Live Keycloak disable | With provisioning on locally, disable a user in Strapi | Keycloak user disabled by the job; reactivation cancels stale work |
| M6 | Development database reset | Follow `docs/migration/lms/KEYCLOAK-JOB-TRANSITION.md` | Reset was done (`02-DEV-RESET.md`); confirm the dev database has no `keycloak-sync-outbox` residue |
| M7 | CSRM mail | Trigger a CSRM email (e.g. password setup) in development | Delivered to the stub transport with the configured sender |
| M8 | CSRM attachment upload/download | Upload and download an attachment on a CSRM request | Works with `IDAMBOX_PRIVATE_*` settings; digest verified; another requestor cannot fetch it |
| M9 | Operator confirmations | Review observations 41–43 and the reviews recorded as `lms orchestrator session` | Confirmed or redone by the operator |

## Initial check (2026-11-04)

The operator ran initial tests against Strapi and the existing CSRM application, and both returned good results. That covers the smoke level of A14 and of M1, M2, M7 and M8 on the CSRM side. It does not replace the catalogue above.

## Open items carried forward

- Windows portability of `scripts/lms/workspace-packages.test.mjs` (amendment needed).
- A deterministic visual harness before the matrix is used again.
- EdBright contrast (Phase 5 criterion 6) and the "Linotte" wording in Phase 5 criterion 3.
- Job runner throughput (one job per poll per instance) is a follow-up.
