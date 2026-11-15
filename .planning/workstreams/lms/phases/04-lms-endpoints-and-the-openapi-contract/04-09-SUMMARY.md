# 04-09 summary: Student test list, attempt start/resume and answer save

**Status: COMPLETE 2026-11-07.** Tasks 1-2 are committed with progress observations 23-24. The once-per-plan backend suite is green.

| Task | Commit | Observation | Targeted checks |
|---|---|---|---|
| 1. List safe tests and start or resume one owned attempt | `cb97bdcd` | 23 | both type checks; attempt-start HTTP 8/8; writing, scope, freeze and academic tests 68 pass, 0 fail, 1 PostgreSQL skip |
| 2. Save only same-test answers with server timing | `bfb21b32` | 24 | both type checks; attempt-start HTTP 13/13; inventory regenerated |

Task 1 results:

- `GET /v1/lms/online_tests` lists in-scope tests; `POST /v1/lms/online_tests/{testId}/attempts` starts or resumes one owned `ONLINE` attempt for a current-class module test or an unrevoked own entrance assignment. A Tutor without Student enrolment gets no player access.
- The start locks owner, class, module, test definition (04-08 helper) and assignment, then re-reads the chain, the class membership and the assignment. Concurrent starts return the same attempt; a submitted attempt is never retaken (409). Resume caps elapsed time at the frozen duration measured from the server `startedAt`; untimed tests have no deadline.
- List and start projections are explicit constructors matching the safe schemas: no correctness, correct indices or text, answer key, explanation or score at any level.
- Review fix: the start transaction first resolved membership through the shared resolver, which reads link tables on a separate connection; on single-connection SQLite every start waited for the pool and timed out. The start now reads membership through the transaction-bound query API, and re-reads the entrance assignment after its lock.

Task 2 results:

- `PUT /v1/lms/online_tests/{testId}/attempts/{attemptId}` replaces the owned in-progress attempt's answers atomically after validating every question against the test and every selected index against the frozen options; option texts are derived server-side.
- Duplicates, foreign attempts or questions and forged server fields are refused with no change. A timed attempt past its deadline returns 409 and keeps the last accepted answers; a submitted attempt refuses every save. A late submit (04-10) grades the last accepted answers.
- The inventory lists 30 served and 15 pending LMS operations; only its `lms` section changed.

## Backend suite: PASS

`pnpm --dir apps/backend test` at `022758ce` (macOS): 3,802 tests, 3,765 pass, **0 fail**, 37 skipped (PostgreSQL-gated and POSIX-only), 5,748 s. The CSRM authorization matrix passes unchanged.

Evidence limits: PostgreSQL cases are gated and were skipped on this host.
