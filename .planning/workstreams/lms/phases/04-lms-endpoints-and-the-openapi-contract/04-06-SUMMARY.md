# 04-06 summary: serve writing homework and the Student submission lifecycle

**Status: COMPLETE 2026-11-07.** Tasks 1-4 are committed with progress observations 14-17. Task 2 was re-applied after amendment 5 (approved at `6905780f`, recorded in `771ca834`); Task 4 was added by amendment 6 (approved at `3fb20b6d`, recorded in `5019358c`). The once-per-plan backend suite re-run is green.

| Task | Commit | Observation | Targeted checks |
|---|---|---|---|
| 1. Draft, update and submit an owned writing submission | `ad05707f` | 14 | both type checks; 5/5 writing HTTP tests |
| 2. Serve homework/feed and scoped submission reads | `99dd68fb` | 15 | both type checks; 11/11 writing HTTP tests |
| 3. Align the attempt and practice scope rules (amendment 4) | `4d7a0a11` | 16 | both type checks; 22/22 record-scope unit, 11/11 writing HTTP tests |
| 4. The record-scope integration test sends the approved attempt-save field (amendment 6) | `8ed4a130` | 17 | test type check; record-scope integration 15 pass, 0 fail, 1 PostgreSQL-gated skip |

Task 1 results:

- Create takes the Student and homework from the admitted scope; update accepts `submissionText` only; submit sets `SUBMITTED` and the server `submittedAt` with one `SUBMITTED` event in the same transaction. Concurrent submits and a completed retry return the stored result with one transition and one event; an audit failure rolls the submit back.
- Refusals (forged ownership, lifecycle or release fields, another Student, missing, invalid or wrong-application bearers, a homework moved to another class, lost membership, update after submit) leave records, events and the upload provider untouched.
- Rows are locked owner, class, module, homework, submission (and their relation links on PostgreSQL) before the chain is re-read, matching the parent-side relation-write order.

## Why amendment 4

The `submission-create` scope rule written in 04-02 read `writingHomework`, but the approved request field is `homeworkId`, so the rule denied every valid create. Task 1 corrected it within its covered file. The unit test `lms-record-scope.unit.test.ts`, covered only by completed 04-02, pins the old key (1 of 22 fails). Two more 04-02 rules have the same defect: `own-in-progress-attempt` reads `answers[].question` (approved: `questionId`), and `practice-attempt-create` reads `questionSet`/`questionSetItem`/`question` (approved: `questionSetId`/`itemId`/`questionId`), and the unit test pins those too, so 04-09 and 04-11 would stop on it again. Amendment 4 adds 04-06 Task 3, which aligns both rules and the unit test in one change.

## Why amendment 5

04-06 Task 2 (homework list, detail and feed; submission list and detail) was implemented and reviewed: 11/11 writing HTTP tests passed and the regenerated inventory changed only its `lms` section (21 served, 24 pending). The approved ledger binds the submission reads to `student-writing.listWritingSubmissions` and `student-writing.getWritingSubmission`, so the work had to touch the submission router and controller, which Task 2's file list does not include. The orchestrator ruled that the normative ledger prevailed and committed it at `24105804`; the batch verifier then refused its progress observation (`Unapproved progress path`), because it admits only a task's own listed files. That ruling was wrong: the commit was reverted at `4fd94961` and no observation records it. A check of all 47 ledger rows found the same gap in 04-07 Task 2, 04-09 Task 2 and 04-10 Task 1. Amendment 5 adds exactly those files to those four tasks. After approval, Task 2 is re-applied unchanged as a new commit.

## Why amendment 6

The 04-06 backend suite at `d75553c2` ran 3,766 tests: 3,728 pass, 2 fail (one test and its parent), 36 skipped. The failing test is in `lms-record-scope.integration.test.ts`, a Phase 3 test that no Phase 4 plan covers. Two of its attempt-save calls still send `answers[].question`, so after Task 3 the in-progress save is denied. Its foreign-question refusal still passes, but only because the field is missing. Amendment 4 updated the unit test but missed this file. No other test sends a pre-contract key to a scope rule. Amendment 6 adds 04-06 Task 4, which changes those two request keys to `questionId`.

## Backend suite re-run after amendment 6: PASS

`pnpm --dir apps/backend test` at `93894717` (macOS): 3,766 tests, 3,730 pass, **0 fail**, 36 skipped (PostgreSQL-gated and POSIX-only), 5,391 s. The CSRM authorization matrix passes unchanged. The two failures above are resolved. The inventory lists 21 served and 24 pending LMS operations.
