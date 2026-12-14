# Phase 16 backend evidence (plans 16-01 to 16-06)

Date: 2026-11-27. Start revision `3e5cb5b7`, Windows 11 host, SQLite disposable runtimes. Targeted validation per `SingleAgentPrompt.md` "Validation scope"; no full suite was run.

## Change set

`apps/backend/src`: `lms/attempts/start-save.ts`, `lms/attempts/submit-result.ts`, `lms/practice/operations.ts`, new `lms/practice/eligibility.ts`, `lms/progress/aggregates.ts`, `lms/scope/{filters,operations,predicates}.ts`, `lms/http/schemas.ts`, `api/lms-question-set/{routes,controllers}/practice.ts`, `bootstrap/idambox-lms-role-function-api-catalogue.json`, `bootstrap/seed-lms-data.ts` (FunctionAPI count 46). Contract: `docs/references/specification.json`, `docs/references/served-operations.json`. Checker: `scripts/lms/check-phase4-contract.mjs`, new `scripts/lms/phase16-contract.mjs`, `scripts/lms/check-phase4-contract.test.mjs`. Generated clients: `apps/lms` and `apps/csrm` `src/lib/api/generated/schema.d.ts`. Minimal LMS web compatibility (parse-only optional fields; submit sends `submissionOrigin: 'EXPLICIT'`): `apps/lms/src/features/tests/{test-schema,result-service,result-service.test}.ts`, `apps/lms/src/features/progress/progress-schema.ts`, `apps/lms/e2e/student-fixtures.ts`. Backend tests and helpers as listed in the commit.

## Checks and results

| Check | Result |
|---|---|
| B0 default-branch backend parity | `git log HEAD..origin/main -- apps/backend` empty after fetch |
| B1 `grading:build`, maintenance-switch refusal, `tsc`, tests `tsc` | Clean |
| `node --test scripts/lms/check-phase4-contract.test.mjs` | 116/116 |
| `check-phase4-contract.mjs --contract` and `--complete` | contract verified, items [1, 2, 4, 5] active, 0 pending |
| `pnpm --dir apps/lms api:generate` / `api:check` | Matches the specification |
| CSRM declaration (B2) | Regenerated; diff only LMS paths, schemas and operations; `pnpm --dir apps/csrm typecheck` clean; committed with the contract |
| `lms-record-scope.unit` | 24/24 |
| `lms-endpoints-attempt-start` | 15/15 |
| `lms-endpoints-attempt-submit` | 11/11 (after the predicate fix) |
| `lms-endpoints-practice` | 21 passed, 1 skipped (PostgreSQL concurrency evidence: no PostgreSQL target on this host) |
| `lms-endpoints-progress` | 25/25 |
| `lms-endpoints-attempt-freeze` | 8 passed, 1 skipped (PostgreSQL) |
| `lms-domain-seeds` | 18 passed, 2 skipped (PostgreSQL) |
| `lms-domain-boot` | 14 passed, 1 skipped (PostgreSQL) |
| `lms-exam-redemption` | 7 passed, 1 skipped (PostgreSQL) |
| `lms-endpoints-contract` | 85/85 |
| `lms-authorization-matrix` | 663/663 |
| `authorization-matrix` (CSRM, unchanged) | 237/237 |
| `served-operations` | 13 passed, 1 failed: the IAM seed assertion that expects only CSRM Functions, pre-existing and recorded in Phase 15 |
| `contract-catalogue` | 44 passed, 1 failed: "IAM root SCIM contract is additive…" compares LMS schemas with the raw Phase 4 ledger. It already failed at `3e5cb5b7` (Phase 15's approved Mastery, CreatePracticeAttempt, submission-count and KP-cohort shapes are not composed there); Phase 16's paths and schemas now also reach it. Debt: compose approved LMS deltas in that test |
| `catalogue-reseed` | 2 passed, 1 failed: `GET:/api/v1/me/access` has two FunctionAPI rows (CSRM and LMS); not a URL this phase touched; pre-existing |
| LMS web | `typecheck` clean; `lint` 0 violations; `vitest related` on the changed schema/service files 979/979 |

Findings fixed during the run: the practice answer path did not load the item's source answer (a mistake item looked like bank content); the submit record-scope predicate refused any body key but `answers`; a practice view kept an empty set; the matrix fixture's mistake item had no source answer; pinned operation counts in seed, contract and served-operations tests.

## Not run

- Full backend, CSRM and LMS suites (not required; no shared harness, bootstrap or grant loader changed).
- PostgreSQL concurrency evidence (no PostgreSQL target here): pending, not passed.
- CSRM consumer E2E and the Phase 8 performance spec: excluded. The change adds LMS-only operations and projections; no CSRM request path, shared grant loader, global policy or measured route changed.
- LMS E2E for the backend plans: the compatibility layer was not run through Playwright after the web 07/08 work was parked (see `STATE.md`).
