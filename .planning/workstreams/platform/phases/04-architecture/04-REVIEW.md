---
phase: 04-architecture
reviewed: 2026-12-17
range: 9b2446d58..HEAD
status: findings-fixed
---

# Phase 4 code review

The phase changed 364 files, with 5,760 lines added and 25,280 removed, not counting JSON or the lockfile. Most of the removals are the hand-written LMS schemas and the contract checks named after phases, which 04-08 replaced. The review read in full the code where a mistake would change what a person may do or see, or where work could be lost:

| Area | What was checked |
|---|---|
| `csrm/ai/ai-jobs.ts` and the `platform/jobs` lanes (04-06) | One job per key; a start that rolls back leaves no job; the lease when a process stops; the retry's owner; that a failure message keeps no detail |
| `platform/http-body/request-body.ts` (04-07) | Limits hold with or without a declared length; a refusal drains the body without keeping it; the parsed body reaches the route and the original request comes back |
| `lms/http/class-records.ts` and `lms/attempts/admitted-test.ts` (04-08) | The same admission, narrowing by class, per-row check and projection as the files they replace; the same lock order for an attempt |
| `web-auth/session-token.ts` and its callers (04-10) | A token is sent only while it is valid and never after a failed refresh, in both apps |
| `use-generation-job.ts` (04-11) | A check whose job is no longer the one shown is dropped, so a stale job never replaces a newer one |
| The harness template (04-01) | The template holds no API token or test record; its name changes with the compiled source and with every setting that changes what the boot stores; two processes can't share a database file |

## Findings

| # | Severity | Finding | Outcome |
|---|---|---|---|
| R-1 | Medium | `ai-jobs.integration.test.ts` skipped "two starts at once share one job" on PostgreSQL. Its comment said the workflows' own tests proved it there, but those tests run only on SQLite. Concurrent starts on PostgreSQL had no test. | Fixed. The test takes a transaction lock, as a workflow's row lock orders two starts, and runs on both databases. |
| R-2 | Low | `pnpm turbo run test` for an app also runs the tests of the packages it uses, and `risk-table-view`'s test script rebuilds its `dist`, which the backend loads. A filter that leaves the package out doesn't stop this. | Recorded in `04-VALIDATION.md`. Don't run package tests while a backend run is going. |

Nothing else was found that changes behaviour. The full backend run, compared test by test with the baseline, is the check for the moves this review didn't read line by line.
