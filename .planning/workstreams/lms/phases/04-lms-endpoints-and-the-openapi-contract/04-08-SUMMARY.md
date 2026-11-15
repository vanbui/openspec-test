# 04-08 summary: port pure grading and freeze persisted attempt interpretation

**Status: COMPLETE 2026-11-07.** Tasks 1-2 are committed with progress observations 20-22 (22 is a Task 2 follow-up within its own files). The once-per-plan backend suite re-run is green.

| Task | Commit | Observation | Targeted checks |
|---|---|---|---|
| 1. Curate the grading workspace package and meaningful fixtures | `478d1061` | 20 | package build; 11/11 node:test fixtures |
| 2. Freeze ordered definitions when the first attempt starts | `813f54ce` | 21 | both type checks; freeze integration 8 pass, 0 fail, 1 PostgreSQL skip; LMS domain, writing and scope suites 397 pass, 0 fail, 27 skips |
| 2 (follow-up). Bounded user-write inventory | `96c80245` | 22 | write-discipline, freeze and online-test domain suites 143 pass, 0 fail, 8 skips |

Task 1 results:

- `@idambox/online-test-grading` ports the source package's pure logic unchanged (all-or-nothing set equality, weighted points defaulting to 1, percentage rounded to two decimals, zero for empty or zero-point sets, malformed selections normalised to blank). The two source helper files are merged into `grading.ts`.
- The package has no dependencies; it builds with the backend's installed TypeScript and emits a CommonJS `dist` entry. It is not yet linked into the workspace: the backend dependency and the `pnpm-lock.yaml` change belong to 04-10 Task 3. `dist/` is build output and is not committed.
- Numeric question and knowledge-point ids are internal grading coordinates only; they never change HTTP `documentId` identity.

Task 2 results:

- Once any attempt exists, the test's duration, type, delivery mode, ordered questions and options, points, explanations, knowledge points and passages cannot change. That includes a passage shared through another test's question, and parent-side inverse relation changes. No snapshot schema is added.
- The freeze is enforced on Document Service, database, bulk, component and relation-helper writes. Attempt creation and definition writes lock their test rows in ascending id order before the deciding reads. Both race orders are tested, and the freeze survives a restart.
- Existing Phase 3 refusals keep their own codes ahead of the freeze (rule middleware first; the bulk guard is run before the freeze check on bulk writes). The freeze test accepts those codes where Phase 3 refuses first (type and delivery mode on a test with questions, bulk create, test-side question replacement).
- Behaviour change from Phase 3: an attempt with no answers can no longer be deleted, because the retained attempt is the durable freeze marker of the approved no-snapshot design. An attempt with answers keeps its Phase 3 `LMS_DEPENDANTS_EXIST` refusal.
- Refusals leave rows, link tables and events unchanged.

## Why the Task 2 follow-up

The first 04-08 backend suite at `c9331394` ran out of memory in `iam-write-discipline.unit.test.ts` (3,747 tests, 3,709 pass, 1 fail, 37 skipped; the crash also dropped that file's later tests from the count). Its production inventory follows helper calls up to 24 levels, and the self-recursive relation and parent resolvers in `definition-lock.ts` multiplied the paths it explored. With that file stubbed, the inventory took 36 s and 1.6 GB before and after Task 2; with it, it exhausted a 3 GB heap. `96c80245` makes both resolvers iterative with unchanged results; the inventory again covers 412 files in about 38 s with no violations.

## Backend suite re-run: PASS

`pnpm --dir apps/backend test` at `74f3e6c5` (macOS): 3,789 tests, 3,752 pass, **0 fail**, 37 skipped (PostgreSQL-gated and POSIX-only), 6,093 s. The CSRM authorization matrix passes unchanged. 04-08 adds no endpoint, so the inventory still lists 27 served and 18 pending LMS operations.

Evidence limits: PostgreSQL cases are gated and were skipped on this host.
