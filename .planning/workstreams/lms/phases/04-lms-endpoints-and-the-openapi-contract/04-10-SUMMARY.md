# 04-10 summary: atomic submit, own result and linked Tutor preview

**Status: COMPLETE 2026-11-08.** Tasks 1-3 are committed with progress observations 25-27. The once-per-plan backend suite is green.

| Task | Commit | Observation | Targeted checks |
|---|---|---|---|
| 1. Submit and grade owned attempts through the curated grading package | `c26dbcc9` | 25 | both type checks; submit HTTP 3/3; attempt start, save and freeze tests 24 pass, 0 fail, 1 PostgreSQL skip |
| 2. Prove submit races and serve own result and linked Tutor preview | `207ca771` | 26 | both type checks; submit/result/preview HTTP 8/8; inventory regenerated |
| 3. (amendment 7) Grading package resolves its tooling inside its own boundary | `2b740732` | 27 | package build and 11/11 package tests; boundary and workspace checks 17/17; backend `tsc` exit 0 |

Task 1 results:

- The backend depends on `@idambox/online-test-grading` as a workspace package (lockfile updated with `pnpm install --offline --ignore-scripts`, nothing downloaded), and every compiling backend script builds it first.
- Submit locks owner, class, module, test definition, assignment and attempt, reads membership inside the transaction, and grades only the persisted answers against the frozen definition. It writes correctness, score, `SUBMITTED`, server `submittedAt`, capped elapsed time and one deduplicated `SUBMITTED` event in one transaction. Client grading fields are refused. A retry returns the stored outcome with no second grading or event.

Task 2 results:

- The result returns only the caller's own submitted attempt for that test, with stored grading and an analysis of explanations and knowledge points. An in-progress attempt or another person's result is refused.
- The preview admits only an explicit linked-class Tutor of a module test, never an entrance test, and rechecks a revoked class link.
- Grading, answer-write and audit failures roll back the whole submit. Concurrent save and submit commit one coherent result; concurrent retries grade once. Stale membership and cross-test pairing are refused.
- The inventory lists 33 served and 12 pending LMS operations; only its `lms` section changed.

Task 3 results (amendment 7, approved by operator vanbui at reviewed revision `83872ec8`):

- `packages/online-test-grading` declares `@idambox/typescript-config` (`workspace:*`), `@types/node` 24.10.0 and `typescript` 5.9.3 as dev dependencies, builds with `tsc -p tsconfig.json`, and extends `@idambox/typescript-config/base.json` with no `typeRoots` path into `apps/backend`. `pnpm-lock.yaml` gains only those three importer entries (offline install, 0 downloaded).
- `scripts/lms/check-package-boundaries.test.mjs`, failing one test since `478d1061`, passes again.
- The package's `dist/` build output is not ignored by any rule and is not committed; it was removed after the checks.

## Backend suite: PASS

`pnpm --dir apps/backend test` at `d4f2e5cf` (macOS): 3,810 tests, 3,773 pass, **0 fail**, 37 skipped (PostgreSQL-gated and POSIX-only), 5,266 s. The CSRM authorization matrix passes unchanged.

Evidence limits: PostgreSQL cases are gated and were skipped on this host. The workspace boundary check is not part of the backend suite; it was run separately in Task 3.
