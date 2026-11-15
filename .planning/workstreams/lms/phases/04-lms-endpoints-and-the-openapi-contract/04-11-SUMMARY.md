# 04-11 summary: practice question sets and deduplicated practice attempts

**Status: COMPLETE 2026-11-08.** Tasks 1-4 are committed with progress observations 28-32. Task 4 ran under amendment 8. The backend suite re-run had one failure, a CSRM test that matched a random ID; that file passes on its own (see below).

| Task | Commit | Observation | Targeted checks |
|---|---|---|---|
| 1. Serve practice question sets: materialise, list and get | `394b09e4` | 28 | both type checks; practice HTTP 9/9 (1 PostgreSQL skip) |
| 2. Store a private practice retry key with physical uniqueness | `f7f10078` | 29 | both type checks; model and practice tests 50 pass, 0 fail, 3 skips |
| 3. Deduplicate practice HTTP attempts before mastery effects | `0acacc0d`, follow-up `61296933` | 30, 31 | practice HTTP 17 pass, 0 fail, 1 skip; practice HTTP plus record scope 46 pass, 0 fail, 2 skips; served-operations 14 pass, 0 fail, 1 skip; user-write scan 43/43 |
| 4. (amendment 8) Phase 3 model tests follow the retry-key registration and index | `5fa60053` | 32 | both type checks; four files 36 pass, 0 fail, 1 PostgreSQL skip |

Results:

- A Student materialises a question set from their own submitted attempt. Only answers graded `isCorrect === false` become items. The set, subject, item and question chain is checked inside the write transaction, and concurrent materialisations create one set.
- A practice attempt takes an opaque `requestId`. The server derives a private `requestKey` from the admitted owner and that ID; the key is unique on both engines. An identical retry returns the stored attempt with no second mastery effect, including after a restart. The same `requestId` with different answers gets 409. Concurrent identical requests create one row. Correctness, owner and time are set by the server. The existing `registerPracticeMastery` transaction is still the only code that applies mastery, and a failure there rolls the whole attempt back.
- Server-created attempts with no `requestId` get a random server key. The documentId is still left to Strapi.
- Existing rows are backfilled before schema sync with a legacy key derived from the Student and attempt; a collision or missing Student is an invariant violation. On SQLite, tightening the column to NOT NULL rebuilds the table. With foreign keys on, that rebuild deleted relation link rows, so it runs with `PRAGMA foreign_keys = OFF` and is followed by `PRAGMA foreign_key_check` on the table and its link tables. Strapi's schema sync never tightens an existing column's nullability, so this step is needed.
- Practice responses pass the safe schema: a question with null `images` returns an empty list.
- The inventory lists 37 served and 8 pending LMS operations; only its `lms` section changed.

## Backend suite

First run at `1d295c15`: 3,833 tests, 3,771 pass, 23 fail, 39 skipped. Two failures were the IdamBox user-write discipline scan, which could not trace a scope reader passed in as a parameter (fixed in scope, `61296933`). The other 21 were Phase 3 model tests outside the approved files (fixed under amendment 8, `5fa60053`).

Re-run at `cca97fb4` (macOS): 3,833 tests, 3,793 pass, 1 fail, 39 skipped, 5,348 s. The failure is `assessment-workflow.integration.test.ts`, "mounted contextual Risk routes reject hostile parents, fields, references, releases, and actors". Its leak check `/SQL|stack|database|email|username/i` matched a randomly generated documentId (`cbeijnhgu4ldsqlhlmhapbw1` contains "sql"). The response was `{"data":[{"documentId":"…","displayName":"Jane Doe"}]}`, so no internal detail leaked. That file passed 45/45 on two isolated re-runs at the same revision. It is a CSRM test, not edited here; the false positive is left for the csrm workstream. Every LMS test passed. The CSRM authorization matrix passed unchanged.

Evidence limits: PostgreSQL cases are gated and were skipped on this host.
