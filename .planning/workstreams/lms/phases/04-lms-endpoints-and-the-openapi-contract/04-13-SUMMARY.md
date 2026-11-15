# 04-13 summary: shared-store public limits and selection data

**Status: COMPLETE 2026-11-08.** Tasks 1-4 are committed with progress observations 35-38. Task 4 was added by amendment 9, approved by operator vanbui (reviewed revision `83ed9cc2`, recorded in `fd01b488`). The once-per-plan backend suite is green.

| Task | Commit | Observation | Targeted checks |
|---|---|---|---|
| 1. Register only the reviewed private infrastructure type | `9d58c433` | 35 | both type checks; domain model and boot tests pass |
| 2. Rate-limit public campus reads through shared database storage | `3497a6d2` | 36 | both type checks; public HTTP pass |
| 3. Bound form bodies before parsing and prove shared limiter behaviour | `ab363db3` | 37 | both type checks; public HTTP 23 pass, 0 fail, 2 PostgreSQL skips; inventory 44 served, 1 pending |
| 4. Name the approved bucket unique index in the Phase 3 invariants test (amendment 9) | `bd657924` | 38 | invariants 16 pass, 0 fail, 1 PostgreSQL skip |

Task 1 results:

- New private type `api::lms-public-rate-limit-bucket.lms-public-rate-limit-bucket` (`lms_public_rate_limit_buckets`) with exactly bucketKey, count, windowStart and expiresAt, all private and hidden from the content manager, no CRUD router, draftAndPublish false. The UID registry holds the original 30 domain types plus this one infrastructure type (31). It is excluded from the business JDL.

Task 2 results:

- `apps/backend/src/lms/public/limiter.ts`: bucket keys are HMAC-SHA256 of dimension, normalized IP or contact, route group and window start; no raw IP or contact is stored. Fixed UTC windows: reads 60/min/IP; form 5/15 min/IP and 3/hour per normalized contact. Claims are atomic on both engines (PostgreSQL table lock, SQLite writer lock taken by the first write, unique-race retry in a fresh transaction). Over budget returns 429 with an integer Retry-After; store or configuration failure returns 503 and reads nothing. The secret is required outside test and development and is never persisted. The TCP peer is used by default; one forwarded hop is honoured only from an exact trusted peer.
- `GET /v1/lms/public/campuses` (paginated documentId and name) and `GET /v1/lms/public/classes` (documentId and className) are `auth: false` with the LMS app-enabled gate only.
- Review fixes before commit: the first cleanup refused requests while an expired backlog remained; cleanup now deletes at most one batch of 100 expired buckets per claim and drains over later claims. The campus test had no campuses to list; fixtures were added.

Task 3 results:

- `global::lms-public-body` (before `strapi::body`) bounds the enrolment form at 16 KiB, by declared length and by streamed bytes, before parsing; a non-JSON type is 415. Other routes, including CSRM, keep their behaviour.
- Review fix before commit: the path match was bypassable by case and trailing slash; it is now normalized, with tests for both.
- `lms_public_rate_limit_buckets_bucket_key_uq` is added to the existing invariant bootstrap.

Task 4 results:

- The Phase 3 invariants test pinned seventeen index names and failed once the bucket unique key existed. Amendment 9 let this one file name the eighteenth index.

Open gap: the approved class model has no campus relation and no selectable flag. No selectability rule was invented; a campus filter on public classes returns an empty list, and every existing class label is listed.

## Backend suite: PASS

`pnpm --dir apps/backend test` at `cebaf82b` (macOS): 3,881 tests, 3,840 pass, **0 fail**, 41 skipped (PostgreSQL-gated and POSIX-only), 5,586 s. The CSRM authorization matrix passes unchanged; 04-13 changed no CSRM test.

Evidence limits: PostgreSQL cases are gated and were skipped on this host, including the cross-process PostgreSQL limiter race.
