# Phase 4 test harness: before and after

The record that plan 04-01 compares against. The full list of test titles, each with its result, is `04-HARNESS-baseline.tsv`.

## Before (Task 1)

The full backend suite on the phase start commit `9dc13c2e6`, run with `pnpm --filter @idambox/backend test` on 17 December 2026, from 09:28 to 11:26.

| Measure | Result |
|---|---|
| Tests (node's count) | 9,770 |
| Passed | 9,661 |
| Failed | 0 |
| Skipped | 109 |
| Test titles in the list | 9,646 |
| Wall time | 1 h 58 min (node's own count: 7,055 s) |
| Sum of the test times | 75 min |

Node also counts the 124 tests that hold subtests, which the list leaves out because each of their subtests is listed. Earlier phases recorded the same counts: 9,661 passed, 0 failed and 109 skipped.

The skipped tests need PostgreSQL, Keycloak or another service that isn't configured, as before.

**The wall time is too high.** Test runs, typechecks and builds in separate clones of the repository ran beside this run for most of its two hours. The test titles and results are valid, but compare the time only with an "after" run made the same way, or rerun both on a quiet machine.

The 25 slowest files by the sum of their test times. A file is named where its tests are defined, so `lms-domain-runtime.ts` is a helper that several test files call:

| File | Tests | Minutes |
|---|---|---|
| `lms-domain-runtime.ts` | 112 | 5.0 |
| `lms-application-slugs.integration.test.ts` | 6 | 1.1 |
| `lms-admin-classes.integration.test.ts` | 23 | 1.0 |
| `iam-write-discipline.unit.test.ts` | 43 | 0.9 |
| `lms-timetable-admin.integration.test.ts` | 4 | 0.9 |
| `authorization-matrix.integration.test.ts` | 289 | 0.8 |
| `lms-role-migration.integration.test.ts` | 5 | 0.8 |
| `my-risks.integration.test.ts` | 15 | 0.7 |
| `lms-endpoints-media.integration.test.ts` | 5 | 0.7 |
| `lms-writing-feedback-boot.integration.test.ts` | 2 | 0.7 |
| `contest-points.integration.test.ts` | 33 | 0.6 |
| `platform-job-schema.integration.test.ts` | 4 | 0.6 |
| `lms-admin-family.integration.test.ts` | 22 | 0.6 |
| `lms-admin-roll.integration.test.ts` | 11 | 0.6 |
| `iam-scim-security.integration.test.ts` | 9 | 0.6 |
| `lms-admin-timetable.integration.test.ts` | 16 | 0.6 |
| `lms-admin-people.integration.test.ts` | 8 | 0.6 |
| `lms-admin-tutor-role.integration.test.ts` | 15 | 0.6 |
| `lms-domain-invariants.integration.test.ts` | 15 | 0.6 |
| `risk-changes.integration.test.ts` | 29 | 0.6 |
| `phase20-notifications.integration.test.ts` | 2 | 0.6 |
| `assessment-seed.integration.test.ts` | 21 | 0.6 |
| `lms-authoring-routes.integration.test.ts` | 10 | 0.5 |
| `people-search.integration.test.ts` | 5 | 0.5 |
| `lms-exam-link-mail.integration.test.ts` | 2 | 0.5 |

## After (Task 4)

The full backend suite at `9bd9bea69`, with 04-01 and plans 04-03 to 04-08, 04-10 and 04-11 applied, on 17 December 2026 from 11:32 to 12:21.

| Measure | Before | After |
|---|---|---|
| Tests (node's count) | 9,770 | 9,847 |
| Passed | 9,661 | 9,732 |
| Failed | 0 | 5 |
| Skipped | 109 | 110 |
| Wall time | 1 h 58 min | 49 min |
| Sum of the test times | 75 min | 28 min |

**Neither time was measured on a quiet machine.** Both runs had other work beside them, the before run much more. The harness is clearly faster: the second and later starts of a harness file copy a seeded database instead of seeding one, and no file compiles an unchanged backend. A quiet rerun of both would give the exact gain.

### Comparison, title by title

9,596 test titles have the same result in both runs. The rest:

| Change | Tests | Why |
|---|---|---|
| Only before | 50 | Each was renamed, moved or replaced in a plan of this phase. The in-memory job registry tests became the stored-job tests in `ai-jobs` (04-06). The risk table view tests became the package's 28 tests (04-10). The storage tests were renamed once the CSRM adapter was gone (04-04, 04-05). The LMS contract drift test and the served-operations reason test were replaced by the register's check (04-08) |
| Only after, passing | 119 | New tests: request bodies (81), `ai-jobs` (14), LMS input validation (8), the harness's reuse (7), job lanes and restarts (3), identity write hooks (2). Renamed: the two storage tests, the served-operations reason and the draft job's retry (4) |
| One more skipped | 1 | `ai-jobs` on PostgreSQL, skipped without a database; it passed in the PostgreSQL run below |
| Failed | 5 | See below |

The five failures:

- **`iam-write-discipline`**: 04-08 moved the attempt lock into `admitted-test.ts` with the reader as a parameter, which the user-write check refuses to follow. Fixed in `f3daa9050`: the shared function builds its own reader.
- **`questionnaire-review-regressions`, three tests**: their fakes had no job table, which the workflows read since 04-06. Fixed in `014f42b38`.
- **`risk-table-view.unit`**: a compiled test left in `.tmp/tests-dist` after 04-10 deleted its source, because `tsc` never removes old output. CI builds from clean. The output was rebuilt from clean.

The same stale output let `proposal-job-registry.unit` run its 10 tests against code 04-06 removed. They count as passed in both runs, but only the before run tested live code.

No test changed result because of the template or the single compile.
