---
phase: quick-261106-cl7
plan: 01
status: complete
workstream: csrm
cross_workstream: lms (LMS Phase 1 evidence tooling)
commits:
  harness: 3f8abb79
  baseline: 3c4fd12b
---

# Quick 261106-cl7: let the LMS benchmark web report accept routes outside the frozen set

**This changes LMS Phase 1 evidence tooling**, which the lms workstream owns. **The lms workstream must rerun
`capture-web --run-id=p3-after`** (a new attempt; existing attempts are kept) before the 03-16 Task 2 gate can close.
This task did not run `capture-web` and did not write to any LMS run directory.

## Cause

`apps/csrm/e2e/performance.spec.ts` now also measures Requestor `/app/notifications` (Phase 19.1, `0714c4e9`). That
is intended and stays, with its default budget. The LMS harness freezes 10 route/actor pairs in
`apps/backend/scripts/lms-benchmark/web-routes.json`, and `validateWebRecords` in `report.mjs` rejected any record
whose entry count differed: "Web record has 11 route/actor entries; 10 required". `cli.mjs capture-web` therefore
marked every new capture INCOMPLETE.

## Change

### CSRM: the baseline documents the route (`3c4fd12b`)

`docs/performance/phase-08-baseline.md` did not mention `/app/notifications`. A new "Routes measured since Phase 8"
section records:

- the route, its actor, and the phase that added it;
- its budget: the default ceilings, with no override;
- its first recorded medians from this task's E2E run: 242,246 delivered JS bytes (80.7 % of 300,000), 21.5 ms
  TTFB and 212 ms LCP candidate;
- that the LMS harness lists the route outside its frozen set.

### Harness (`3f8abb79`)

- `web-routes.json` is unchanged, with its 10 pairs. The p1-before baseline was captured with 10, so the comparison
  stays like-for-like.
- `validateWebRecords` no longer checks the total entry count. Each frozen pair must still appear exactly once with
  five samples, under the unchanged budget, fresh and measured. A missing or duplicated frozen pair is still
  INCOMPLETE ("N records, exactly 1 required").
- The new `webRecordsOutsideFrozenSet(records, expected)` returns the extra pairs as "actor route" labels.
  `capture-web` stores them on each attempt as `outsideFrozenSet` and prints them. The report's web section lists them
  as `Measured, outside the frozen set: …` and never as incompleteness. Attempts captured before this change have no
  such field and render as before.
- `scripts/lms-benchmark/README.md` states the rule.

## Tests

New case in `apps/backend/tests/lms-benchmark.unit.test.ts`, against the real `web-routes.json`:

- 10 frozen + 1 extra (`Requestor /app/notifications`): complete, with the extra listed. The generated report's web
  section shows the attempt COMPLETE with the extra listed.
- 9 frozen + 1 extra: INCOMPLETE (`… 0 records, exactly 1 required` for the missing pair).
- a duplicated frozen pair (10 entries in all): INCOMPLETE (2 records for the duplicate, 0 for the pair it displaced).

The old count check would have failed the first case.

## Verification

| Check | Result |
| --- | --- |
| `pnpm --dir apps/backend test` (the full backend suite: both `tsc` builds, then every compiled test) | exit 0; 3,713 tests: 3,677 passed, 0 failed, 36 skipped |
| The compiled lms-benchmark unit test on its own, before the full suite | 14 of 14 passed |
| The fresh 11-entry `baseline-desktop.json` from the E2E run below, through the changed `validateWebRecords` against the frozen list (read-only check, no run directory touched) | no reasons; `outsideFrozenSet` is `["Requestor /app/notifications"]` |

## CSRM gate

| Command | Result |
| --- | --- |
| `pnpm --dir apps/csrm typecheck` | passed |
| `pnpm --dir apps/csrm test --maxWorkers=6` | 257 files, 6,777 tests passed (twice, from 261106-cc6; nothing under `apps/csrm` changed since) |
| `pnpm --dir apps/csrm api:check` | passed (no change to the generated schema) |
| `pnpm --filter @csrm/web test:e2e --project=desktop e2e/performance.spec.ts` | 12 passed (4.5 min), with no dev servers running |

During the E2E run the production web server logged `Error: The destination stream closed early` a few times. No test
failed. This is the server's log of a response stream that ended early.
