# 04-04 summary: serve class announcements and materials

**Status: COMPLETE 2026-11-07.** Tasks 1-2 are committed with progress observations 9-10. The once-per-plan backend suite is green.

| Task | Commit | Observation | Targeted checks |
|---|---|---|---|
| 1. Announcement list and detail with audience-aware scope | `cc3914ca` | 9 | both type checks; 7/7 content tests (projection, scope, HTTP: two Students, linked and unlinked Tutors, dual branch and revocation, filters and paging, side-effect-free refusals) |
| 2. Material list and detail through the module-to-class chain; served-operations inventory | `fc796183` | 10 | both type checks; 11/11 content tests; 212/212 served-operations and authorization-matrix tests |

The exact parent and revision hashes are in the progress array of `docs/contract-gaps/lms-endpoints-approval.md`; `--implementation 04-04` exits 0.

Review notes:

- Hidden, unknown and malformed detail identifiers are refused with 403, the same denial vocabulary as the 04-03 class and module routes, so no response discloses whether a record exists.
- Images and PDFs are projected as namespaced file references (`/api/v1/lms/files/{documentId}`) with name, MIME type and size only; no storage URL, key or provider metadata.
- Orchestrator correction in Task 2: the test's refusal helper parsed every refusal body as JSON, but the router answers an unmounted method (POST, PUT, DELETE on materials) with a plain-text 405 before any LMS code runs. The helper now skips only the envelope check for 405 and keeps the leak, state-snapshot and provider-call checks.
- The regenerated inventory changes only its `lms` section (10 served, 35 pending) and `generatedAt`; every pre-Phase-4 array is unchanged.

## Once-per-plan backend suite: PASS

`pnpm --dir apps/backend test` at `98e7127a` (macOS): 3,750 tests, 3,714 pass, **0 fail**, 36 skipped (PostgreSQL-gated and POSIX-only), 5,376 s. The CSRM authorization matrix passes unchanged.
