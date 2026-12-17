---
phase: 4
slug: architecture
status: complete
nyquist_compliant: true
wave_0_complete: true
created: 2026-12-17
---

# Phase 4 - Validation

Each plan ran the checks its changes reach, and the full suites ran once on the final code commit (D-16). This file records what ran, the results, and what was not run in full (`SingleAgentPrompt.md`, "Validation scope").

The backend suite ran in full three times instead of four: before 04-01, after 04-01 with every other backend plan but 04-09, and on the final commit. The approval for 04-09 came after the second run, so "after the last backend plan" and "on the final commit" are the same run.

## Per plan

| Plan | Requirement | Checks | Result |
|---|---|---|---|
| 04-01 | ARCH-08 | Full backend suite before and after, title by title; `harness-reuse.unit` | Same results except four failures from other plans, fixed; 7 new tests pass (`04-HARNESS.md`) |
| 04-02 | ARCH-01, ARCH-07 | none (documents) | n/a |
| 04-03 | ARCH-03 | Boundary rule tests, the moved package check, `pnpm unused`, `check-audit` | 25 script tests pass; the other checks pass |
| 04-04 | CLEAN-05, ARCH-02 | Spreadsheet, provider, storage, CLI and job invariant tests | 2,235 unit tests pass with 04-05 |
| 04-05 | ARCH-02 | Identity, SCIM, matrix, served operations and endpoint tests; showcase | Tests pass; showcase below |
| 04-06 | ARCH-04 | Job and CSRM AI tests on SQLite and PostgreSQL | 1,105 CSRM integration tests pass; jobs and AI jobs 278 of 279 on PostgreSQL, then 20 of 20 for `ai-jobs` after the skipped test was made to run |
| 04-07 | ARCH-05 | Body limit table, multipart, hardening and import tests | 81 cases and 82 integration tests pass |
| 04-08 | ARCH-06, CLEAN-05 | Contract check, contract and endpoint tests, attempt tests on both databases | 2,592 and 2,291 pass; attempts and exams 171 on SQLite and 213 on PostgreSQL |
| 04-09 | ARCH-02 | Tests of each moved module and of each file whose imports changed, both matrices, served operations | 3,690 pass in 98 files |
| 04-10 | CLEAN-05 | Package tests, both apps' unit tests, typecheck, lint and builds, risk table integration | All pass: CSRM 11,110, LMS 2,419; `risk-table-view` 28, `performance-metrics` 20, `web-auth` 108 |
| 04-11 | CLEAN-05 | The six screens' unit tests, `pnpm unused`, the backend names' tests | Pass; the screens' E2E specs run in the full CSRM suite below |
| 04-12 | all | The three full suites on the final commit | Below |

## Full suites on the final code commit

| Suite, on `753ecf384` | Result | Phase 3 |
|---|---|---|
| Backend, SQLite | 9,726 pass, 0 fail, 110 skipped | 9,661 pass, 109 skipped |
| Backend files with PostgreSQL variants, on PostgreSQL 16 | 1,917 pass, 0 fail, 0 skipped in 69 files; all 110 tests the SQLite run skipped ran clean | not run |
| CSRM E2E | 410 pass, 1 fail, 40 skipped. The failure is a known intermittent (below) | 410 pass, 1 fail, 40 skipped |
| LMS E2E, all five parts | 2,235 pass, 0 fail, 493 skipped: OIDC edbright 1,031, OIDC bproton 1,031, development shell 73, real backend 100; the theme proof passes | 2,234 pass, 1 fail, 493 skipped |

The E2E suites ran from 14:16 to 16:36 on the code of `753ecf384`. The commits after it change no code that runs: the E5 rules and the phase records, and E4 (`0280d8697`), which moves one type and leaves all 812 compiled backend files identical. After E4 the backend's lint and typecheck pass uncached, `pnpm boundaries` reports 235 and `pnpm unused` is clean.

The CSRM failure is `exports-and-imports.spec.ts:470` on mobile: axe found 4.08:1 contrast on the import's Select file step. Run alone three times it passed twice and failed once, the failure taking 0.8 s against 1.6 s. Phase 3 recorded the same check failing on mobile in this spec and passing in 10 repeats (`03-08-SUMMARY.md`), so it predates this phase; 04-11 moved the screen's state but changed no markup or class. Phase 3's two known intermittents, `request-attachments.spec.ts:965` and LMS `video-playback.spec.ts:42`, passed this time.

The backend's 110 skips all need PostgreSQL: the 109 the baseline also skipped, and the new `ai-jobs` PostgreSQL suite. The second row runs every file with such a test against a disposable PostgreSQL container, with `LMS_PG_GATE_REQUIRED=true`, so a missing setting fails instead of skipping.

## Showcase

On `0280d8697`, 2026-12-17: `node docker/showcase/showcase.mjs secrets`, `bootstrap` and `verify` all exit 0 with production images built from this commit. Jane Doe, Sam Reyes and Dana Ortiz sign in to CSRM as Requestors and Bob Doe as a Security Analyst, each with no failure, and each opens the LMS dashboard in the same Keycloak session. This covers the sign-in strategy's move (04-05) and the shared web modules (04-10) under real Keycloak sign-in. The stack was stopped afterwards; its data volumes were kept.

## Not run

- The performance specs were loaded, not timed, outside the full E2E runs. Timing needs a quiet machine.
- CI: the workflow changes (`pnpm boundaries` and the script tests) are unproven until GitHub runs jobs again.

## A landmine found in this phase

`pnpm turbo run test` for an app also runs the tests of the packages it uses. `risk-table-view`'s test script rebuilds the `dist` that the backend loads, and a filter that leaves the package out doesn't stop it. Don't run web or package tests while a backend run is going.
