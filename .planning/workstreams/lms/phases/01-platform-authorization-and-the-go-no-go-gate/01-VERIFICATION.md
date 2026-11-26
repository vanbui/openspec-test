---
phase: 01-platform-authorization-and-the-go-no-go-gate
verified: 2026-11-04T00:00:00Z
status: human_needed
score: 5/5 success criteria evidenced in execution; operator UAT outstanding
overrides_applied: 0
initial_check:
  date: 2026-11-04
  by: operator vanbui
  result: "Initial testing of Strapi and the existing CSRM application returned good results."
uat_outstanding:
  automated: 12
  manual: 7
audit_acknowledged:
  milestone: v1.0
  at: 2026-11-19
  status: human_needed
---

# Phase 1: Platform authorization and the go/no-go gate — Verification Report

**Phase goal:** A second application's grants cost CSRM nothing, and the go/no-go is decided on measurement.

**Status:** `human_needed`. All 21 plans have summaries. Execution recorded the operator GO (2026-10-21) and ADR 0007 Accepted (decision A, 2026-10-22, `8f53cfdb`). On 2026-11-04 the operator smoke-checked Strapi and the existing CSRM application, and both returned good results. The operator will complete the full UAT below later. Until then, this report stays `human_needed` and does not block Phase 3 (D-22 lets Phase 3 run once Phase 1 has landed).

## Observable truths (roadmap success criteria)

| # | Truth | Execution evidence | UAT status |
|---|---|---|---|
| 1 | `docs/performance/lms-go-no-go.md` records the synthetic-catalogue benchmark, and the operator's go/no-go decision is recorded before plan 2 | `01-01-SUMMARY.md`, `01-01-GO-NO-GO-REVIEW.md`; GO recorded 2026-10-21 | Manual re-read (M1) |
| 2 | LMS routes refused by `global::idambox-app-enabled` with the flag off; CSRM unchanged under `IDAMBOX_APP_CSRM_ENABLED` and the `csrmAppIsEnabled` alias; schema-sync behaviour recorded in ADR 0007 | `01-03-SUMMARY.md`, `01-04-SUMMARY.md` | Automated A2, A3; manual M2 |
| 3 | CSRM access unchanged after the Requestor birthright migration and the policy split; app-scoped loading; a second birthright Role per Application refused | `01-05*-SUMMARY.md`, `01-06-SUMMARY.md`, `01-08-SUMMARY.md`, `01-09-GATE.md` | Automated A1, A4–A6; manual M3 |
| 4 | Multiple token audiences; cross-application tokens refused; `effective_access?application=lms` returns only LMS access | `01-09-SUMMARY.md`, `01-09b-SUMMARY.md`, `01-10-SUMMARY.md`; live realm check in `01-11-SUMMARY.md` | Automated A8, A9; manual M4, M5 |
| 5 | Grant cache (60 s TTL, request memo, lifecycle invalidation, `grantsGeneration` cross-node disable); re-measure shows no budget breach and fewer round trips; ADR 0007 Accepted | `01-07-SUMMARY.md`, `01-07b-SUMMARY.md`, `01-11-SUMMARY.md` (benchmark `p1-after-3`) | Automated A7, A10, A11; manual M6, M7 |

## UAT test catalogue

### Automated (repeatable by command; no human judgement needed)

Compile the targeted backend tests first: `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false`, then run `node --test apps/backend/.tmp/tests-dist/tests/<NAME>.js`.

| ID | Test | Command / file | Proves |
|---|---|---|---|
| A1 | Full backend suite, including CSRM's unchanged authorization matrix | `pnpm --dir apps/backend test` | Criterion 3 and the standing gate |
| A2 | Application flags and the generic app-enabled policy | `lms-application-flags.unit.test.js` | Criterion 2: LMS refused when off, CSRM alias honoured |
| A3 | Schema-sync probe on disposable state | `lms-schema-sync-probe.unit.test.js` | Criterion 2: the D-02 finding stays reproducible |
| A4 | Role migration, rerun and rollback (SQLite; PostgreSQL variant when available) | `lms-role-migration.integration.test.js` | Criterion 3: Requestor birthright and one birthright per Application |
| A5 | App-scoped effective grants on populated rows | `lms-effective-grants.integration.test.js` | Criterion 3: only the route application's Functions load |
| A6 | Generic grant gate plus CSRM record scope | `lms-policy-isolation.integration.test.js` | Criterion 3: the policy split preserves CSRM |
| A7 | Grant cache and revocation (two caches, one database) | `lms-grant-cache.unit.test.js`, `lms-grant-revocation.integration.test.js` | Criterion 5: TTL, invalidation and cross-node disable |
| A8 | Token audiences and client-to-application binding (local JWKS) | `lms-token-binding.unit.test.js`, `lms-token-binding.integration.test.js` | Criterion 4: cross-application refusal |
| A9 | Application-aware effective access, plus contract drift | `lms-effective-access.integration.test.js`; `pnpm --dir apps/csrm api:check` | Criterion 4 and contract backward compatibility |
| A10 | CSRM web gate | `pnpm --dir apps/csrm typecheck`, `test`, `test:e2e` | Standing gate: CSRM unchanged |
| A11 | CSRM Phase 8 performance spec | per `docs/performance/phase-08-baseline.md` (quiet machine) | Criterion 5: no budget breach |
| A12 | Benchmark harness self-test | `lms-benchmark.unit.test.js` | Criterion 1: the harness still measures what the record claims |

### Manual (needs a human, a live stack or an operator decision)

| ID | Test | Steps | Expected |
|---|---|---|---|
| M1 | Go/no-go record | Read `docs/performance/lms-go-no-go.md` | The baseline, GO decision (2026-10-21), its four conditions and the implementation acceptance (decision A) are attributed to the operator |
| M2 | LMS off in a running Strapi | Start Strapi with `IDAMBOX_APP_LMS_ENABLED=false`; call any LMS-scoped route with a valid token | Refused by `idambox-app-enabled`; CSRM screens still work |
| M3 | Birthright guard in the admin panel | In `http://localhost:1337/admin`, try to save a second Role with `birthright: true` for Application `csrm` | Save refused with a clear validation error |
| M4 | Live cross-application refusal | With the `iam` compose stack and Keycloak verification enabled locally, sign in through `idambox-lms` and call a CSRM route, then the reverse | Both refused (401/403); same-application calls succeed |
| M5 | Effective access per application | Call `GET /api/v1/me/access?application=lms` and `?application=csrm` for a user who holds roles in both | Each response lists only that application's access |
| M6 | Disable takes effect immediately | Disable an IdamBox User in the admin panel while they hold a live CSRM session | The next API call is refused without waiting for the 60 s TTL |
| M7 | Accepted limits | Read the ADR 0007 accepted limits (cold-miss latency, base `/my_requests` p50) | Operator agrees they remain acceptable; re-measure with the real LMS types in Phase 3 |

## Initial check (2026-11-04)

The operator ran initial tests against Strapi and the existing CSRM application, and both returned good results. That covers the smoke level of A1/A10 and the CSRM side of M2. It does not replace the catalogue above.

## Open items carried forward

- Re-measure boot growth and base `/my_requests` once Phase 3 registers the real `lms-*` types (GO condition 3; ADR 0007 accepted limits).
- The midPoint realm fingerprint in `docker/midpoint/e2e/journey-seed.test.mjs` is stale since 01-09b (IAM; outside the standing gate).
