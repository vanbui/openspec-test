# 04-14 summary: bounded pending enrolment leads

**Status: COMPLETE 2026-11-08.** Tasks 1-3 are committed with progress observations 39-41. Task 3 was added by amendment 10, approved by operator vanbui (reviewed revision `9d9e966e`, recorded in `2b9a3107`). The once-per-plan backend suite is green.

| Task | Commit | Observation | Targeted checks |
|---|---|---|---|
| 1. Create one pending public lead with supported stored fields | `a1b6c26e` | 39 | both type checks; enrolment HTTP and domain model 37 pass, 0 fail, 1 skip; public HTTP 23 pass, 0 fail, 2 skips |
| 2. Prove denial, duplicate and privacy behaviour over HTTP | `4bb2a731` | 40 | enrolment HTTP 29/29; served-operations 15/15 after regeneration |
| 3. Keep malformed form bodies out of logs; literal progress routes (amendment 10) | `fd6eae75` | 41 | enrolment, public, progress, domain model and served-operations 103 pass, 0 fail, 3 skips; contract check 23/23 |

Task 1 results:

- `POST /v1/lms/enrolments` is `auth: false` with the LMS app-enabled gate only. The handler validates the eight supported fields with the shared input schema (unknown fields, status, provisionedUser, class preference, identity or role fields are 400 before any write), trims names and phones, lower-cases emails, claims the shared form budget for the normalized contact email, then writes.
- `apps/backend/src/lms/enrolment/pending.ts`: one transaction first takes a no-op locking write on the campus row (SQLite writer lock, PostgreSQL row lock), refuses an unknown campus with a generic 400, and creates a PENDING lead through the Document Service (so the existing pending-only people guard runs) only if no pending lead with the same normalized email and campus exists. No unique constraint or schema field was added. No user, profile, account, job or provider call.
- Accepted and duplicate submissions return the byte-identical `{"accepted":true}`.
- Review fix before commit: the first version changed the email validation in the shared input schema file, which must stay byte-equal to the approved ledger; it was reverted and the test uses a case-only email variant.

Task 2 results:

- Oversized (413) and non-JSON (415) bodies, unsupported fields, an unknown campus and a disabled LMS app refuse before any write or budget claim. The 4th same-contact submission in an hour and the 6th same-IP submission in 15 minutes are 429 with an integer Retry-After and roll back both budget dimensions. Three concurrent normalized duplicates create one PENDING lead and receive identical acknowledgments.
- After every refusal and duplicate, every other application table (users, profiles, event log, jobs and the rest) is unchanged, no provider call is made, and no submitted value appears in any response or captured server log. An ordinary APPROVED create is still refused by the people guard.
- The inventory lists 45 served and 0 pending LMS operations; only its `lms` section and timestamp changed.

Task 3 results (amendment 10):

- A malformed JSON form logged its raw body, with all submitted personal data, through the shared parser error. `lms-public-body.ts` now strips that text from a downstream error on the enrolment route; the malformed-JSON row is back in the Task 2 test.
- `scripts/lms/check-phase4-contract.test.mjs` had failed since 04-12 Task 1 because `progress.ts` built its routes from an array. The three routes are now literal with unchanged behaviour. That check is not part of the backend suite.

Known failure outside this workstream: `scripts/lms/verify-visual-evidence.test.mjs` fails because the CSRM demo commit `80a1fa7b` changed `apps/csrm/next.config.ts`, a frozen input of the Phase 2 visual evidence. It is not an LMS change and was not altered.

## Backend suite: PASS

`pnpm --dir apps/backend test` at `d8334fb8` (macOS): 3,910 tests, 3,869 pass, **0 fail**, 41 skipped (PostgreSQL-gated and POSIX-only), 5,623 s. The CSRM authorization matrix passes unchanged; 04-14 changed no CSRM file.

Evidence limits: PostgreSQL cases are gated and were skipped on this host, including the PostgreSQL campus row-lock path for concurrent duplicates.
