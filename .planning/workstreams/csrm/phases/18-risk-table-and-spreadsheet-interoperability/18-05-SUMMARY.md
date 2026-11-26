---
phase: 18-risk-table-and-spreadsheet-interoperability
plan: 05
subsystem: web (risk table)
tags: [risk-table, data-grid, tanstack-table, performance, spike, route-budget, next-dynamic]
status: complete
requires: ["18-03", "18-04"]
provides:
  - the Risks route /app/review/assessments/{documentId}/risks, gated before any read, with its server skeleton
  - RecordLocalNav, the X-58 local navigation
  - the lag harness (measure and assert modes) and createRiskTableAssessment
  - percentile in performance-metrics.ts
  - the spike's recorded decision, SPIKE_DECISION=pass
  - the request Files table on demand, and data-table-skeleton.tsx (ruling E-1, T-a)
affects: ["18-06", "18-11", "18-12", "18-13", "18-14", "18-17", "18-18", "18-19"]
tech-stack:
  added: []
  patterns:
    - "A DataTable consumer that may have no rows loads the DataTable through next/dynamic, behind the shared skeleton from data-table-skeleton.tsx"
    - "A gated analyst record route: the review gate before any read, one cached read shared with the metadata"
key-files:
  created:
    - apps/csrm/app/(app)/app/review/assessments/[documentId]/(record)/risks/page.tsx
    - apps/csrm/app/(app)/app/review/assessments/[documentId]/(record)/risks/loading.tsx
    - apps/csrm/src/components/csrm/record-local-nav.tsx
    - apps/csrm/src/components/csrm/data-table-skeleton.tsx
    - apps/csrm/src/features/risk-table/assessment-record.ts
    - apps/csrm/src/features/risk-table/risk-table-skeleton.tsx
    - apps/csrm/src/features/risk-table/analyst-risk-table.tsx
    - apps/csrm/e2e/risk-table.spec.ts
    - apps/csrm/e2e/risk-table-performance.spec.ts
    - apps/csrm/e2e/helpers/risk-table-fixtures.ts
    - apps/csrm/src/features/attachments/files-list-on-demand.test.tsx
    - apps/csrm/src/lib/performance/approved-copy/18-UI-SPEC.md
  modified:
    - apps/csrm/src/components/csrm/data-grid.tsx
    - apps/csrm/src/components/csrm/data-table.tsx
    - apps/csrm/src/features/attachments/files-list.tsx
    - apps/csrm/src/features/assessments/assessment-server-schema.ts
    - apps/csrm/e2e/performance.spec.ts
    - apps/csrm/src/lib/testing/performance-metrics.ts
decisions:
  - "18-05: T-b measured 22,648 bytes gzip for the shared TanStack chunk against 15,694 (table-core's core imports the cell-selection, pinning and visibility utils), so T-a: the request Files table loads on demand"
  - "18-05: SPIKE_DECISION=pass (ruling E-2); Task 4 skipped; the VoiceOver pass joins 18-VALIDATION's Manual-Only checks"
  - "18-05: DataTableSkeleton moves unchanged into data-table-skeleton.tsx, re-exported by data-table.tsx"
metrics:
  duration: 151min (2026-11-19T06:12:38Z to 08:43Z wall-clock, including the pilot's stop for rulings E-1 to E-5)
  completed: 2026-11-19
actuals:
  tokens: 60700
  tasks: 4
  commits: 13
---

# Phase 18 Plan 05: The Risks route and decision 7's spike Summary

The risk grid opens on the assessment's real Risks route. The route is gated before any read, has a server skeleton and the X-58 local navigation, and renders the server's mode. Every measured criterion of decision 7's spike passes on it, and the pilot recorded `pass` (ruling E-2). The grid's TanStack features pushed `/app/requests/{documentId}` over its 300,000 budget. Ruling E-1's T-b was measured first and could not shrink the shared chunk, so T-a fixed the breach: the request Files table loads on demand behind its loading state. Task 5 then asserted every lag threshold, and form 12's full Playwright run held.

Plan: `.planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-05-PLAN.md`. Started 2026-11-19T06:12:38Z at HEAD `568207e8`. The base: `b33e46cbeb01503035b4131b8be6169cb908099d`, read from 18-01-SUMMARY (form 5).

## Commits (branch `csrm`)

| SHA | Gate | Subject |
| --- | --- | --- |
| `81d19558` | RED (Task 1) | test(18-05): list the Risks route in the zod guard before its page |
| `d1288e17` | GREEN (Task 1, tracer) | feat(18-05): open the risk grid on the assessment's Risks route |
| `d3331973` | fix (Task 1) | fix(18-05): name the grid from a focusable label beside it and hold its region to the page width |
| `2b7446ae` | Task 2 (the entry alone) | test(18-05): measure the Risks route at the default budget |
| `3e657a8b` | Task 2 | test(18-05): measure the risk grid's lag at 150 and 1,000 risks |
| `2a6bead3` | RED (Task 2 fix) | test(18-05): parse the analyst detail's release-for-response requirements at the published maxItems |
| `09a276f1` | GREEN (Task 2 fix) | fix(18-05): parse release-for-response requirements up to the contract's 4,008 |
| `09a1da80` | fix (Task 2) | fix(18-05): await the fill's own effect in the lag harness and report what a failed step saw |
| `fbf75c68` | RED (ruling E-1, T-a) | test(18-05): load the Files table on demand behind its loading state (ruling E-1, T-a) |
| `be7ddd52` | GREEN (ruling E-1, T-a) | fix(18-05): load the request Files table on demand behind its loading state (ruling E-1, T-a) |
| `1194cf02` | Task 3 | docs(18-05): record the spike's measurements and the pilot's decision |

The pilot's commits inside the plan's span were `d93bd118` (rulings E-1 to E-4 and UI-SPEC amendment 16), `8d4b00c4` (the third upstream merge, lms only) and `ed65005b` (ruling E-5). Task 5 changed no file (`pass`).

## Task 3: the spike's result (decision 7, D-04)

Each criterion, with its evidence. Task 1's are from verify run 2 and the tracer gate. Task 2's are from verify run 4 (2026-11-19T07:49:46Z to 07:53:24Z, measure mode, 3 fresh pages per fixture, 1440 × 900, Chromium 145.0.7632.6). The route bytes are from the post-fix run 4. Task 5 then asserted the same thresholds (below).

| Criterion | Result | Evidence |
| --- | --- | --- |
| axe, both modes | **pass** | 0 serious or critical violations, editable (the run's 12-risk draft, before and after the walk) and read-only (`ASM-E2E-P7-RELEASED-001`, `aria-readonly="true"`). Run 1's `aria-required-children` was fixed in place (`d3331973`) |
| The APG walk, both modes | **pass** | Exactly one `[tabindex="0"]` in the grid after every key: Tab in, the four arrows, End, Home, Ctrl+End, Ctrl+Home, PageDown, PageUp, Enter then Escape, F2 then Escape, Shift+ArrowDown, Ctrl+A, Escape, Tab out |
| 1024 overflow and focus | **pass** | The grid's own container scrolls its 21 default columns, with no page overflow before or after; after Tab, `expectFocusNotObscured` holds and the first column header sits at or below the application header (ruling 12) |
| The screen-reader pass | **deferred to the operator's UAT** (E-2) | This session cannot run VoiceOver. The pass joins 18-VALIDATION's Manual-Only checks, with the steps below |
| The route budget (ruling 17) | **pass** | The Risks route 277,757 of 300,000, no override |
| Lag at 150 risks, comfortable | **pass** | p75 16 ms (limit 100), max 32 ms (200), no long animation frame while scrolling (0 over 50 ms, limit 2), keydown accounting 105 of 105 in each sample, no breach |
| Lag at 1,000 risks, compact | **pass** | p75 80 ms (limit 200; per sample 80, 80, 80), max 112 ms (500), no long animation frame while scrolling (0 over 200 ms), accounting 105 of 105, no breach. The key script's own frames over 50 ms (64 in sample 1) are recorded, not asserted |
| Tokens only | **pass** | No hex, `hsl(`, `rgb(` or `oklch(` in `src/features/risk-table/`, `data-grid.tsx`, `record-local-nav.tsx` or the route |

**The screen-reader observations.** None were made in this session. The VoiceOver pass in both modes is deferred to the operator's UAT under ruling E-2, as a Manual-Only check in `18-VALIDATION.md`, with the executor's steps:
1. Sign in in dev mode as "Continue as Security Analyst" (Bob Doe).
2. **Read-only:** open `ASM-E2E-P7-RELEASED-001` and add `/risks` to its address.
3. **Editable:** open any Draft and add `/risks`.
4. Check the grid's name `Risks`, the column and row headers, the cell line read through `aria-describedby`, the range and fill announcements, and the read-only line.

A defect it finds is a UAT finding, fixed in the grid.

**The pilot's choice, verbatim** (`18-PLAN-CHECK.md`, "The pilot's rulings during execution (2026-11-19)"):

> **E-2. The spike (decision 7, D-04): `pass`.**
> - Every measured criterion passes with a wide margin:
>   - axe: 0 serious or critical in both modes;
>   - the APG walk: one tab stop after every key;
>   - the 1024 overflow and the focus checks;
>   - lag at 150 risks: p75 16 ms, max 32 ms;
>   - lag at 1,000 risks: p75 80 ms, max 112 ms;
>   - tokens only.
> - **The screen-reader criterion's VoiceOver pass** in both modes is a manual check that this session cannot run. It joins 18-VALIDATION's Manual-Only checks for the operator's UAT, with the executor's steps:
>   - the grid's name `Risks`;
>   - the column and row headers;
>   - the cell line through `aria-describedby`;
>   - the range and fill announcements;
>   - the read-only line.
>
>   A defect it finds is a UAT finding, fixed in the grid. It reopens the spike as `exception: screen-reader` (decision 3) only if the grid cannot be fixed.
> - `SPIKE_DECISION=pass`. Task 4 does not run, and nothing is installed.

SPIKE_DECISION=pass

**Task 4** (the package check before `@tanstack/react-virtual`): **skipped**, under ruling E-2 ("Task 4 does not run, and nothing is installed"). `apps/csrm/package.json` and `pnpm-lock.yaml` are unchanged since the base; Task 5's verify proved it.

## The D-24 triage (ruling E-1)

**The breach.** Task 2's run 3 measured `/app/requests/{documentId}` at 306,593 against 300,000. `data-grid.tsx` named the grid's TanStack features on `@tanstack/react-table`'s barrel, and the TanStack chunk every DataTable route shares grew from 15,694 to 22,901 bytes gzip. The requests route loaded that chunk through its Files section's DataTable.

**T-b first: measured, and not clean. Recorded why.**
- **What was built** (working tree only; never committed; kept in the scratchpad as `18-05-E1-Tb/`):
  - `src/components/csrm/data-grid-features.ts` mirrored the grid's six feature objects, which the ruling counts as five (sizing and resizing are two objects).
  - Each was copied from 9.2.4's own definitions on the public entry points only: the custom-feature helpers on `@tanstack/react-table` (`assignTableAPIs`, `assignPrototypeAPIs`, `callMemoOrStaticFn`, `makeStateUpdater`, which the package's `custom-features` skill documents), and the per-feature functions on `@tanstack/react-table/static-functions` (an `exports` entry with typed, JSDoc-documented functions).
  - No manifest, lockfile or `next.config.ts` change.
- **The parity test, written first** (`data-grid-features.test.ts`):
  - It pinned 9.2.4 for both packages and fingerprinted the library's six definitions.
  - It compared the mirror with the library's own features on two live `useTable` tables: the hooks, the initial state, the column defaults, the options, the installed APIs, their memoisation, and every getter through 13 changes of state.
  - It checked the public-entry boundary, and that the grid names none of the six on the barrel. Each failure names the module to re-sync.
  - RED ran first (the module missing). GREEN reached 8 of 8.
  - Four mutations were each caught: a dropped memo dependency, a missing API, a changed default, an unmemoised row API.
- **The scratch build** (`.tmp/scratch-18-05-tb`): the shared TanStack chunk measured **22,648** bytes gzip against **15,694** (the 1% band is 15,537 to 15,851). It fell 253 bytes, because only the feature objects moved into the grid's chunk.
- **Why it cannot measure clean.** In 9.2.4, table-core's core modules import the per-feature utils: `core/row-models/createCoreRowModel.js` imports the cell-selection utils, and `core/headers/coreHeadersFeature.utils.js` and `buildHeaderGroups.js` import the pinning and visibility utils.
  - Those core modules are on every DataTable route, so those three util modules sit in the shared chunk, keeping every function any route uses.
  - That holds whichever public entry the grid reaches them through. In the build, the sizing and resizing utils (reached by no core module) did move to the grid's chunk; the other three did not.
  - Only a copy of the utils themselves would move them, and that is a vendored copy of the library's internals, not the small public-entry module the ruling allows.
  - So T-b was reverted (my own uncommitted work), and nothing of it is committed.

**T-a: done, test-first, measured the same way before its GREEN.**
- `FilesList` loads the DataTable through `next/dynamic`. While the table comes, it shows the DataTable's own loading state (`Loading files`, the existing copy), with the list's columns at the table's layout.
- `DataTableSkeleton` and its layout classes move unchanged into `src/components/csrm/data-table-skeleton.tsx`, which carries no TanStack code. `data-table.tsx` re-exports them, so no importer changes.
- With SSR, a request with files still renders its table on the server. A request whose Files section has no file to list (the measured `RAR-E2E-NAV-OWNER-001`) loads no TanStack code on its first load.
- RED `fbf75c68` (3 failing cases), then GREEN `be7ddd52`.
- **Measured on the working tree before the GREEN** (`performance.spec.ts`, desktop, 15 passed, 1.5 min). Every route is within its limit:

| Route | Before (Task 2 run 3) | After (before the GREEN) | Limit |
| --- | --- | --- | --- |
| `/app/requests/{documentId}` (Requestor) | 306,593 | **282,553** | 300,000 |
| `/app/risks` (Security Analyst) | 295,340 | 294,881 | 300,000 |
| The Risks route (Security Analyst) | 278,933 | 277,756 | 300,000 |
| `/app/risks/{documentId}` | 272,146 | 270,753 | 295,000 |
| `/app` (Requestor) | 235,202 | 233,813 | 300,000 |
| The editor | 403,248 | 402,054 | 455,000 |
| `/app/assessments/{documentId}` | 282,280 | 280,887 | 300,000 |
| `/app/assessments/{documentId}/history` | 242,284 | 240,897 | 300,000 |

- **The shared TanStack chunk:** 22,405 bytes gzip in the T-a scratch build (`371xr3qp7gfuq.js`; 22,413 as delivered), against 18-03's 15,694. It is the chunk that T-b could not shrink. On the requests page it is no longer in the document's first load: it arrives at 107 ms unreferenced, as another route's post-hydration prefetch, which `performance.spec.ts` records apart and never budgets. `/app/risks` and the Risks route still load it, within their limits.
- **Refused and not used:** T-c, T-d, any budget raise and any override. `PERFORMANCE_BUDGETS` and `ROUTE_BUDGET_OVERRIDES` are unchanged.

## Task 5: the threshold gate

For `pass`, Task 5 changed no file. Its verify (the ruling E-5 copy) ran detached from 2026-11-19T07:55:30Z to 08:42Z and ended **`EXIT=0`**. It covered:
- the base read and the two-segment `segments` check;
- the committed summary's `SPIKE_DECISION=pass`;
- `apps/csrm/package.json` and `pnpm-lock.yaml` unchanged since the base, with no `@tanstack/react-virtual`;
- the targeted assert run;
- form 12's full run and its comparison;
- form 14's check with the Risks route;
- the clean tree.

**The targeted assert run** (`RISK_TABLE_LAG_1000=1`; `risk-table.spec.ts` and `risk-table-performance.spec.ts`, desktop): 6 passed, 0 failed, 0 skipped, 2.9 min. Every lag threshold was asserted at both fixtures, with no exception:
- **150 risks:** p75 16 ms (100), max 32 ms (200; per sample 32, 32, 24), no long animation frame while scrolling, breaches none;
- **1,000 risks:** p75 88 ms (200; per sample 88, 88, 80), max 104 ms (500; per sample 112, 104, 104), no long animation frame while scrolling, breaches none;
- the axe and APG describe passed again.

**Form 12's full run** (both projects, the empty `18-playwright-allow-list.json`): 361 tests in 43.6 min. Its comparison line:

`E2E expected=321 unexpected=0 flaky=0 skipped=40 allowed=0 listed=0`

| Expected | Unexpected | Flaky | Skipped | Allowed | Listed |
| --- | --- | --- | --- | --- | --- |
| 321 | 0 | 0 | 40 | 0 | 0 |

- The run printed no `NOT_ALLOWED`, `ALLOW_LIST_STALE`, `ALLOW_LIST_GREW`, `RUN_ERRORS` or `NO_TEST_PASSED`.
- Against the base's 355 (315 passed, 40 skipped), it has six more tests, all passed: `risk-table.spec.ts`'s 4, the 150-risk lag fixture, and the Risks route's `performance.spec.ts` entry.
- The tree was clean afterwards. The two `failed-to-find-server-action` lines in the web server's log are harness noise that 17.2-15's full runs also show; no test failed.

**Form 14's check, after the full run** (every route measured since `T0`, none at `HEADROOM_FAIL`):
- `ROUTE_BYTES /app/risks/{documentId} as the Security Analyst: 270752` (limit 295,000)
- `ROUTE_BYTES /app/requests/{documentId} as the Requestor: 282552` (300,000)
- `ROUTE_BYTES /app as the Requestor: 233812` (300,000)
- `ROUTE_BYTES /app/review/assessments/{documentId} as the Security Analyst: 402045` (455,000)
- `ROUTE_BYTES /app/assessments/{documentId} as the Requestor: 280888` (300,000)
- `ROUTE_BYTES /app/assessments/{documentId}/history as the Requestor: 240893` (300,000)
- `ROUTE_BYTES /app/review/assessments/{documentId}/risks as the Security Analyst: 277755` (300,000)

The same run measured `/app/risks` at 294,880 of 300,000 (5,120 left) and `/app/requests` at 277,138.

## Verifies

How they were run:
- Each `<automated>` was extracted byte for byte by a node script into `$S/18-05-T<k>-verify.plan.sh`, copied to `-verify.sh`, checked with `bash -n`, and run detached through setsid from the repository root after `source "$S/node24.sh"`.
- The listener probe was empty before every run.

| Run | Log | Window (UTC) | Exit | What it showed |
| --- | --- | --- | --- | --- |
| Task 1, run 1 | `18-05-T1.run1.log` | 06:29:02 to 06:30:01 | 1 | Playwright 1 passed, 3 failed (axe in both modes; the 1024 overflow), fixed in `d3331973` |
| Task 1, run 2 | `18-05-T1.log` | 06:32:50 to 06:33:44 | **0** | vitest 516; typecheck; style 0; Playwright 4 passed (48.4 s); tree clean |
| Task 1, tracer gate | `18-05-T1-tracer-gate.log` | 06:35:26 to 06:36:20 | **0** | the same; Playwright 4 passed (48.3 s) |
| Task 2, run 1 | `18-05-T2.run1.log` | 06:37:37 to 06:42:39 | 1 | the requests budget; the 1,000-risk grid never rendered (fixed in `09a276f1`) |
| Task 2, run 2 | `18-05-T2.run2.log` | 06:57:03 to 07:00:43 | 1 | the requests budget; the 1,000-risk fill step (fixed in `09a1da80`) |
| Task 2, run 3 | `18-05-T2.log` | 07:06:07 to 07:09:38 | 1 | the requests budget only (306,593): the pilot's stop, ruling E-1 |
| Task 2, run 4 | `18-05-T2.run4.log` | 07:49:46 to 07:53:24 | **0** | after T-a: vitest 20; Playwright 17 passed (3.6 min); both lag records complete, 0 breaches; every route within its limit; tree clean |
| Task 5 | `18-05-T5.log` | 07:55:30 to 08:42 | **0** | E-5 copy; the targeted assert run 6 passed (2.9 min); the full run E2E expected=321 unexpected=0 flaky=0 skipped=40 allowed=0 listed=0 (43.6 min); every ROUTE_BYTES line within its limit; tree clean |

**Ruling E-5's substitution.** It binds every verify from Task 2's rerun on.
- **Task 2:** its `<automated>` holds no base read and no `segments` check, so it needs no substitution. The copy is byte-identical to the plan text (sha256 `dc6f041a678b45a8…`), and its split diff (`$S/18-05-T2-ruling-E5.diff`) is empty.
- **Task 5:** the copy replaces form 5's tolerant `segments` text (`$S/merge3/old-segments.txt`, 306 bytes) with the two-segment check (`$S/merge3/new-segments.txt`, 1,219 bytes). It was an exact node string replace, after a check that the new text is ruling E-5's quoted line in `18-PLAN-CHECK.md`. The plan text's sha256 is `e352809743537500…` and the copy's `a18d461011469010…`.
- **Before the run:** on HEAD, the new check passed alone (`SEGMENTS_OK`), and form 5's old check failed on the merge (`SEGMENT_MERGE 8d4b00c4…`), as the ruling foresees.
- **The diff** of the copy against the plan text, split on ` && ` (`$S/18-05-T5-ruling-E5.diff`), shows only that change:

```diff
--- /private/tmp/claude-501/-Users-dylanbui--claude-spares-spare-NnT831/64710e4c-b34c-43d3-a6c7-8ddd4da32bfd/scratchpad/18-05-T5-verify.plan.sh.split	2026-11-19 18:44:09
+++ /private/tmp/claude-501/-Users-dylanbui--claude-spares-spare-NnT831/64710e4c-b34c-43d3-a6c7-8ddd4da32bfd/scratchpad/18-05-T5-verify.sh.split	2026-11-19 18:43:54
@@ -7,8 +7,19 @@
 git merge-base --is-ancestor 48fd2a42aee28f495b83cc0bcb71da6086beff27 "$BASE"
 git cat-file -e "$BASE:.planning/workstreams/csrm/phases/17.2-contest-points-and-rework-rounds/17.2-15-SUMMARY.md"
 git merge-base --is-ancestor "$BASE" HEAD
-MR="$(git rev-list --merges "$BASE"..HEAD)"
-( for M in $MR; do ok=; PS="$(git rev-list --parents -n 1 "$M")" || exit 1; for P in ${PS#* }; do if git merge-base --is-ancestor "$BASE" "$P"
+PAUSE=$(grep -oE '^PHASE_18_PAUSE=[0-9a-f]+' .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-PLAN-CHECK.md | cut -d= -f2 | head -n 1)
+test -n "$PAUSE"
+git cat-file -e "$PAUSE^{commit}"
+RESUME=$(grep -oE '^PHASE_18_RESUME_BASE=[0-9a-f]+' .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-PLAN-CHECK.md | cut -d= -f2 | head -n 1)
+test -n "$RESUME"
+git cat-file -e "$RESUME^{commit}"
+git merge-base --is-ancestor "$BASE" "$PAUSE"
+test -z "$(git rev-list --merges "$BASE".."$PAUSE")"
+test "$(git rev-parse "$RESUME^1")" = "$(git rev-parse "$PAUSE")"
+test -z "$(git diff --name-only "$PAUSE" "$RESUME" -- | grep -v -E '^(\.planning/workstreams/lms/|apps/backend/src/middlewares/lms-video-upload-body\.ts$|apps/backend/tests/lms-video-upload-body\.unit\.test\.ts$)')"
+git merge-base --is-ancestor "$RESUME" HEAD
+MR="$(git rev-list --merges "$RESUME"..HEAD)"
+( for M in $MR; do ok=; PS="$(git rev-list --parents -n 1 "$M")" || exit 1; for P in ${PS#* }; do if git merge-base --is-ancestor "$RESUME" "$P"
 git diff --quiet "$P" "$M" --; then ok=1; fi; done; test -n "$ok" || { echo "SEGMENT_MERGE $M"; exit 1; }; done )
 SP=.planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-05-SUMMARY.md
 test -f "$SP"
```

## Suite runs

| Run | Pass | Fail | Skip | Duration |
| --- | --- | --- | --- | --- |
| Task 1 RED (zod guard) | 139 | 2 | 0 | ~1.5 s |
| Task 1 vitest (5 files), each Task 1 verify run | 516 | 0 | 0 | ~1.5 s |
| Vitest after `d3331973` (10 files) | 607 | 0 | 0 | — |
| Task 1 Playwright, runs 1 / 2 / tracer gate | 1 / 4 / 4 | 3 / 0 / 0 | 0 | 52.8 s / 48.4 s / 48.3 s |
| `percentile` RED, GREEN | 15, 20 | 5, 0 | 0 | — |
| The 4,008 parity case RED; GREEN (20 files) | 0; 1,117 | 1; 0 | 0 | — |
| Task 2 Playwright, runs 1 / 2 / 3 / 4 | 15 / 15 / 16 / 17 | 2 / 2 / 1 / 0 | 0 | 5.0 / 3.6 / 3.5 / 3.6 min |
| E-1 T-b parity test, RED (the mirror missing) | 0 | 1 file | 0 | 0.4 s |
| E-1 T-b parity test, GREEN on the working tree (never committed) | 8 | 0 | 0 | — |
| E-1 T-b mutation checks (4 mutations, each run) | 7, 6, 7, 7 | 1, 2, 1, 1 | 0 | — |
| E-1 T-a RED (`files-list-on-demand.test.tsx`) | 0 | 3 | 0 | — |
| E-1 T-a, the Files and DataTable files before the GREEN (15 files) | 301 | 0 | 0 | — |
| E-1 T-a route measurement, working tree (`performance.spec.ts`, desktop) | 15 | 0 | 0 | 1.5 min |
| Full web suite, run 1 (lint then vitest) | 8,672 | 1 | 0 | 36.4 s (the edit form's case, fixed before the GREEN) |
| Full web suite, run 2 (lint then vitest) | 8,673 | 0 | 0 | 36.5 s |
| Task 5 targeted assert run (`risk-table.spec.ts`, `risk-table-performance.spec.ts`, desktop) | 6 | 0 | 0 | 2.9 min |
| Task 5 full Playwright run (form 12, both projects) | 321 | 0 (0 flaky) | 40 | 43.6 min |

- `pnpm --dir apps/csrm lint` (Next typegen, `tsc --noEmit` and `check-semantic-styles.mjs`) passed with 0 violations before the GREEN.
- A first attempt to add `eslint` to that run failed because the project has no ESLint configuration (`$S/18-05-E1-Ta-web.eslint-config.log`); the project's `lint` script is the typecheck and the style check.
- Two scratch production builds went into the ignored `apps/csrm/.tmp`: `scratch-18-05-tb` (T-b) and `scratch-18-05-ta` (T-a).

## Route bytes

| Route | 18-04's end | Task 2 run 3 (the breach) | After T-a (working tree) | Task 2 run 4 | Task 5 | Limit |
| --- | --- | --- | --- | --- | --- | --- |
| `/app/requests/{documentId}` (Requestor) | 299,316 | **306,593** | 282,553 | 282,552 | **282,552** | 300,000 |
| `/app/risks` (Security Analyst) | — | 295,340 | 294,881 | 294,882 | **294,880** | 300,000 |
| The Risks route (Security Analyst) | — | 278,933 | 277,756 | 277,757 | **277,755** | 300,000 |
| `/app/risks/{documentId}` | 271,372 | 272,146 | 270,753 | 270,755 | **270,752** | 295,000 |
| `/app` (Requestor) | 234,539 | 235,202 | 233,813 | 233,814 | **233,812** | 300,000 |
| The editor | 395,243 | 403,248 | 402,054 | 402,047 | **402,045** | 455,000 |
| `/app/assessments/{documentId}` | 281,375 | 282,280 | 280,887 | 280,885 | **280,888** | 300,000 |
| `/app/assessments/{documentId}/history` | 241,581 | 242,284 | 240,897 | 240,897 | **240,893** | 300,000 |

**The shared TanStack chunk** (gzip, measured from the scratch builds with `$S/18-05-chunks.js`), against 18-03's 15,694:
- after Task 2: 22,901 (`104txpet_-tnr.js`);
- with T-b: 22,648 (`0-0zv3foy0kfa.js`);
- with T-a: 22,405 (`371xr3qp7gfuq.js`, 22,413 as delivered).

T-a leaves that chunk off the requests route's first load. `/app/risks` and the Risks route keep it, within their limits.

## Decisions

**The pilot's rulings, applied.**
- E-1: T-b was measured and could not shrink the shared chunk, so T-a was built, test-first and measured before its GREEN. T-c, T-d, budget raises and overrides were refused and not used.
- E-2: `pass`. Task 4 was skipped, and the VoiceOver pass went to 18-VALIDATION.
- E-3 binds 18-08, 18-09 or 18-13, not this plan: 18-05 ships no record-lookup copy.
- E-5: the substitution, above.

**E-4's confirmations, recorded.**
- 18-05's decisions 1 to 13 (below) are confirmed by the pilot. Decision 5 holds: the gate runs before any read, and a real id and a missing one read the same.
- Accepted deviation: 18-05's off-by-one fix. `assessment-server-schema.ts` now bounds the release-for-response requirements at the contract's 4,008.

**18-05's decisions 1 to 13 (confirmed by ruling E-4).**
1. Display names come from the Overview's own reads (the analyst detail's owner labels and participants, `listRiskTypes`, `listAssessmentRisks`). A failed or refused lookup shows the error or permission state, never `Not set` for a field that is set.
2. The grid shows the active risks (`Risks ({n})`). Withdrawn rows join with §7.3's filter (18-14).
3. `mode.reason` is passed as null, so the reason codes never show. §7.1's banner and sentences are 18-18's.
4. The page header carries the title, number, status badge and `History` from the gate on. The released Print report and Export stay on the Overview until 18-17's shared header.
5. Maya on the analyst route gets the D-23 permission state, not the in-shell not-found the plan text names. Non-disclosure is proved: the real and a missing id read the same. An analyst's missing id is the in-shell not-found.
6. The error state's `Try again` is a link to the route (a server page; no client retry).
7. Arrival focus on the caption (orchestrator amendment 4) is not wired here; 18-18 owns the skip link and its focus.
8. The local navigation's indicator eases in per link (no animation class; off under reduced motion). A sliding indicator needs 18-17's persistent shared layout.
9. The Risks `KeyRoute` entry's `populated` accepts the grid or its first-use heading, since `ASM-E2E-NAV-OWNER-001` may hold no active risk.
10. The lag harness counts an interaction that Event Timing omitted (under 16 ms) at 16 ms, its upper bound.
11. The loading boundary's status takes the grid's own name, `Risks` (no new words).
12. The fixture builder leaves ratings unset and creates risks one at a time (each create takes the assessment's lock). 1,000 risks take about 79 s.
13. axe runs through the shared helper, whose tags add `wcag21a` to the plan's four.

**Executor decisions in this continuation, pending the pilot's confirmation.**
14. **T-b's evidence stays out of the repository.** The parity test and the mirror were written test-first and proven, but T-b did not measure clean, so neither was committed: a mirror that does not move the bytes adds an upgrade burden for 253 bytes. Both, with the grid's diff, are kept in `$S/18-05-E1-Tb/` as the record of why T-b failed.
15. **T-a's loading state is the DataTable's own skeleton, moved, not copied.** `DataTableSkeleton` and its layout classes move unchanged into `data-table-skeleton.tsx`, which carries no TanStack code, and `data-table.tsx` re-exports them, so its importers and the grid are unchanged (06.6 D-02: extended, never forked). The skeleton reads the list's columns, row count and `tableFrom` layout through a context, so it matches the table it stands in for, at the default density, as the DataTable's own first render does.
16. **The Files tests load the table once.** `files-list.test.tsx` and `files-section.test.tsx` render one list and wait for the table in a `beforeAll`, so each case starts from the loaded table as a person sees it after the page settles. The edit form's case waits with `findByRole`. `files-list-on-demand.test.tsx` covers the loading state and the no-load case itself.
17. **The six feature objects count as the ruling's five areas.** Sizing and resizing are two TanStack features. T-b mirrored all six, since the grid passes all six to `tableFeatures`.
18. **The shared TanStack chunk stays 22,405 bytes gzip.** T-a leaves its content as it was. `/app/risks` (294,882, with 5,118 left) and the Risks route still load it on their first load. Under E-1's rule for later plans, `/app/requests/{documentId}`, `/app/risks` and the Risks route are measured before each GREEN that touches a module they share.

## Deviations from Plan

### Auto-fixed issues (before the pilot's stop; accepted or confirmed by E-4)

1. **[Rule 1] axe `aria-required-children`** on the grid's focusable caption. The caption became a labelled paragraph (`data-grid.tsx`, a Task 5 file, edited in Task 1). `d3331973`.
2. **[Rule 1] The 1024 page overflow.** The page and its skeleton now use block flow. `d3331973`.
3. **[Rule 1] The analyst read at the 1,000-risk cap.** `assessment-server-schema.ts` bounded the requirements at 4,007, one below the contract's `maxItems`. The parity case came first, then the fix. `2a6bead3`, `09a276f1` (accepted by E-4).
4. **[Rule 3] `analyst-risk-table.tsx`,** a new client wrapper: the columns carry functions, which cannot cross from the server page.
5. **[Rule 1, harness] The 1,000-risk fill step** waited on the shared live region. It now waits for the editor to close on the anchor. `09a1da80`.

### Directed by the pilot's rulings

6. **[Ruling E-1] The request Files table loads on demand** (T-a), in Phase 14's `files-list.tsx`, outside the plan's file list. It brings the new `data-table-skeleton.tsx` and edits to `data-table.tsx`, a shared module on measured routes, which was measured before its GREEN. `fbf75c68`, `be7ddd52`.
7. **[Ruling E-1] Three existing test files** were adapted to the on-demand table: `files-list.test.tsx`, `files-section.test.tsx` and `request-form.test.tsx`.
8. **[Ruling E-2] The screen-reader pass** is deferred to the operator's UAT and added to `18-VALIDATION.md`'s Manual-Only checks. The existing screen-reader row now points to the new one. `1194cf02`.
9. **[Ruling E-5] Task 5's verify** ran with the two-segment check in place of form 5's tolerant one, proven by its diff.

Files beyond the plan's list:
- `analyst-risk-table.tsx`, `risk-table-keyboard.test.tsx`, `assessment-server-schema.ts` and `contract-response-parity.test.ts`;
- for E-1: `data-table-skeleton.tsx`, `data-table.tsx`, `files-list.tsx`, `files-list-on-demand.test.tsx`, `files-list.test.tsx`, `files-section.test.tsx` and `request-form.test.tsx`;
- for E-2: `18-VALIDATION.md`.

## Known Stubs

None new. 18-03's stubs stand: Mitigation controls show `Not set`, the pick lists sit on the text editor, and the phone card is minimal.

## Threat Flags

None. The change adds no endpoint, auth path, file access or schema change. The Files list still shows only the actions Strapi serves.

## Self-Check

**PASSED.**
- All 12 key files exist.
- All 11 commits exist on `csrm`: `81d19558`, `d1288e17`, `d3331973`, `2b7446ae`, `3e657a8b`, `2a6bead3`, `09a276f1`, `09a1da80`, `fbf75c68`, `be7ddd52`, `1194cf02`.
- `apps/csrm/package.json`, `pnpm-lock.yaml`, `apps/csrm/next.config.ts` and `apps/csrm/playwright.config.ts` are unchanged since the base.
- No path naming Keycloak changed.
- `git status --short` was empty after each commit and after every Playwright run.
- Exactly one line matches `^SPIKE_DECISION=(pass|exception|virtualise)$`.
