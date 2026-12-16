# Phase 1: Metrics

Baseline at `79e94ee4b`, 2026-12-16, macOS, Node 24.24. Test code is counted apart from source; generated code is left out.

| Metric | backend | csrm | lms | packages |
|---|---|---|---|---|
| Dependencies (prod / dev) | 31 / 5 | 24 / 15 | 16 / 15 | |
| Source files | 762 | 728 | 384 | 14 |
| Source lines (TS, TSX) | 149,477 | 118,918 | 19,261 | 890 |
| Test lines | 191,531 | 149,718 | 26,190 | 1,023 |
| Screens | 2 (Strapi admin) | 43 | 60 | |
| Content types / components | 74 / 2 | | | |
| Test files | 517 (257 unit, 250 integration, 10 other) | 381 Vitest, 42 Playwright | 153 Vitest, 58 Playwright | 6 |
| Test suite | 9,647 pass, 107 skipped, in 2 h 12 min | 11,144 pass in 69 s | 2,564 pass in 17 s | |
| knip: files | 4 | 3 | 3 | 0 |
| knip: exports / types nothing uses | 38 / 24 | 71 / 58 | 21 / 8 | 0 |
| knip: unused dependencies | 1 | 3 | 0 | 0 |

The brief's 270,000 and 83,000 lines for the web apps included test code and an older count. Coverage is not measured (D-10).

## After plans 01-02 to 01-07

Counted before the schema decision. The final numbers are in the next section.

| Metric | backend | csrm | lms | packages |
|---|---|---|---|---|
| Dependencies (prod / dev) | 30 / 5 | 21 / 15 | 16 / 15 | |
| Source files | 758 | 728 | 380 | 14 |
| Source lines | 149,201 | 118,551 | 18,877 | 882 |
| Screens | 2 | 43 | 60 | |
| Unit suite | | 11,144 pass | 2,434 pass | |
| knip: files, exports, types, dependencies | 0 | 0 | 0 | 0 |

Source lines fell by 1,035, or 0.4%. The code was already close to free of dead code. Most of its remaining bulk is in use.

## Final, after plan 01-08

Counted at `d8222e742`, the last code commit of the phase.

| Metric | backend | csrm | lms | packages |
|---|---|---|---|---|
| Dependencies (prod / dev) | 30 / 5 | 21 / 15 | 16 / 15 | |
| Source files | 758 | 728 | 380 | 14 |
| Source lines | 149,201 | 118,551 | 18,877 | 882 |
| Test lines | 191,504 | 149,680 | 25,910 | 1,023 |
| Screens | 2 | 43 | 60 | |
| Test files | 516 (256 unit, 250 integration, 10 other) | 381 Vitest, 42 Playwright | 150 Vitest, 58 Playwright | 6 |
| Test suite | 9,645 pass, 107 skipped, in 2 h 15 min | 11,144 pass | 2,434 pass | |
| knip: files, exports, types, dependencies | 0 | 0 | 0 | 0 |

The schema step removed three database columns: `reviewComment` (CSRM question) and `videoEmbedUrl` (LMS homework video and class recording). They are in schema files, so the line counts don't show them.

### Full suites on the final commit

Run on 2026-12-16, SQLite, with the backend suite and the browser suites side by side.

| Suite | Pass | Fail | Skipped | Time |
|---|---|---|---|---|
| Backend | 9,645 | 0 | 107 | 2 h 15 min |
| CSRM E2E | 410 | 1 | 40 | 1 h 4 min |
| LMS E2E, EdBright | 1,031 | 0 | 223 | 20 min |
| LMS E2E, BProton | 1,030 | 1 | 223 | 20 min |
| LMS E2E, shell | 73 | 0 | 25 | 1 min |
| LMS theme builds | passed | | | 3 min |
| LMS E2E, real backend | 100 | 0 | 22 | 1 h 1 min |

Both failures are intermittent and older than the cleanup. Each was repeated alone on this commit and on `79e94ee4b`, the commit before the cleanup, and failed at the same line on both:

| Test | Final commit | Before the cleanup |
|---|---|---|
| CSRM `e2e/request-attachments.spec.ts:887`, mobile, fails at line 965 | 1 of 20 | 6 of 60 |
| LMS `e2e/video-playback.spec.ts:29` (homework video), desktop, BProton, fails at line 42 | 1 of 20 | 1 of 60 |

- CSRM: under reduced motion the test presses Escape within about 10 ms of the text preview taking focus, and the actions sheet beneath closes with it. The likely reason is that the preview has not yet registered for the key.
- LMS: the playback position stays at 0 after the right arrow key. The cause is not known.

## Duplicated lines (jscpd 5.4.3, at least 70 tokens)

| | Lines read | Clones | Duplicated lines |
|---|---|---|---|
| Source | 286,777 | 534 | 11,582 (4.0%) |
| Tests | 344,836 | 925 | 10,659 (3.1%) |

For Phase 4 (CLEAN-05). In source, 7,257 of the duplicated lines are inside one file, `apps/backend/src/lms/http/schemas.ts`. The next largest, in lines:

- 117: `risk-table-view.ts`, in the backend and in CSRM
- 90: `lms/attempts/start-save.ts` and `submit-result.ts`
- 86: CSRM `csv-import-flow.tsx` and `risk-import-flow.tsx`
- 65: CSRM `assessment-draft-job.tsx` and `questionnaire-generation-job.tsx`
- 54: `lms/http/announcements.ts` and `materials.ts`
- 54: CSRM `executive-approver-sheet.tsx` and `nomination-sheet.tsx`

## Full backend suite, baseline (D-12)

**9,754 tests: 9,647 pass, 0 fail, 107 skipped, in 2 h 12 min** (2026-12-16, 14:03 to 16:14, SQLite).

Almost all the skips (at least 106) are cases that need the disposable PostgreSQL gate, which was not configured.

It ran in a separate clone pinned to `79e94ee4b`, the commit before any cleanup. D-12 says the baseline runs before the first deletion. Deletions in the working checkout began while it was still running. They can't reach the clone, so the result describes the code before the cleanup.

This closes the open item from the LMS v2.0 audit, for SQLite: the whole suite passes after the 2026-12-13 fixes.
