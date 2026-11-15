# 04-07 summary: authorize marking, publish-only release, reset and advisory status

**Status: COMPLETE 2026-11-07.** Tasks 1-2 are committed with progress observations 18-19. The once-per-plan backend suite is green.

| Task | Commit | Observation | Targeted checks |
|---|---|---|---|
| 1. Tutor marking and publish through a narrow trusted transition | `668053b1` | 18 | both type checks; 8/8 Tutor writing HTTP tests; Student writing, domain and record-scope suites pass |
| 2. Reset release, linked-class counts and bounded feedback request/latest | `72db2e15` | 19 | both type checks; Tutor, Student and domain writing tests 56 pass, 0 fail, 2 PostgreSQL skips |

Correction: observation 18 records "9/9 Tutor writing HTTP tests". The Task 1 run had 8 Tutor writing HTTP tests, all passing. The observation is not rewritten; this summary is the correction.

Task 1 results:

- Only an admitted human Tutor of the submission's current class can mark (`PUT .../marking`) or publish (`POST .../publish`), and only under the expected revision (`expectedUpdatedAt`; a stale revision returns 409).
- Publish validates the stored rubric and final score, releases atomically with one deduped `PUBLISHED` event, and a completed retry returns the stored result.
- Release fields are written only through a one-shot capability bound to the transaction, target, actor, revision, exact data and field allowlist. Ordinary document, database and bulk writes cannot release a submission or edit a released mark.

Task 2 results:

- Reset clears release, reviewed marking and advisory fields through the same transition, keeps the Student's text and `SUBMITTED` status, cancels any pending or processing feedback job for the submission and appends one `RESET` event.
- Counts (`GET .../counts`) aggregate submitted, released and unreleased work only for the Tutor's current linked classes, with an optional class filter.
- The feedback request returns 503 after admission and scope and creates no job (no AI provider before Phase 7); latest returns only the safe job projection or null. AI output cannot release an assessment.
- The Tutor writing routes mount before the Student `:submissionId` matcher so `/counts` is not captured.

## Backend suite: PASS

`pnpm --dir apps/backend test` at `d68e70bb` (macOS): 3,780 tests, 3,744 pass, **0 fail**, 36 skipped (PostgreSQL-gated and POSIX-only), 5,397 s. The CSRM authorization matrix passes unchanged. The inventory lists 27 served and 18 pending LMS operations; only its `lms` section changed.
