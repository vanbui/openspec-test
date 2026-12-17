---
phase: 04-architecture
plan: 12
status: complete
completed: 2026-12-17
requirements: [CLEAN-05, ARCH-01, ARCH-02, ARCH-03, ARCH-07, ARCH-08]
---

# Plan 04-12 summary: Phase close

**The three full suites ran once on the final code, with nothing failing that passed in Phase 3. The documents, requirements, roadmap and the other workstreams' notices match the code.**

## Review and suites

- `04-REVIEW.md` has the review. R-1, a PostgreSQL test skipped on a false reason, is fixed. R-2, a test command that rebuilds a package the backend loads, is recorded as a landmine.
- `04-VALIDATION.md` has the full suites: backend 9,726 pass and 0 fail on SQLite, with all 110 PostgreSQL-only tests run clean on PostgreSQL 16; CSRM E2E 410 pass and 1 known intermittent; LMS E2E 2,235 pass and 0 fail.
- Van's decisions E4 and E5 landed after the E2E run. They change no code that runs: E5 changes the import rules and the docs, and E4 moves one type, leaving the compiled backend identical.

## Metrics (brief, section 11)

Both columns use the same method on the same machine: "Phase 1" is its final code commit, `d8222e742`, and "Phase 4" is `0280d8697`. Source lines count tracked `.ts` and `.tsx` files outside tests, E2E, fixtures, declarations and generated folders. Phase 1 counted by a method it didn't record, so its own figures in the brief differ a little (149,201 backend lines, 11,582 duplicated).

| Metric | Phase 1 | Phase 4 |
|---|---|---|
| Source lines: backend | 147,672 | 130,433. `lms/http/schemas.ts` went from 16,928 lines to 109: its data is now `contract.generated.json`, generated from the specification |
| Source lines: CSRM (`src`, `app`) | 117,925 | 117,372 |
| Source lines: LMS (`src`) | 18,740 | 18,644 |
| Source lines: packages | 699 | 1,136, with the new `risk-table-view` and `performance-metrics` |
| jscpd 5.4.3, at least 70 tokens, duplicated lines in source | 11,356 (4.00%, 527 clones) | 3,539 (1.33%, 333 clones) |
| The same in tests | 10,818 (2.94%) | 10,705 (2.90%) |
| knip duplicate exports | 8 | 0, and `pnpm unused` fails on one |
| Known violations other than cycles (04-03 → now) | 165 | 121, none from `platform/` or identity |
| Circular dependencies (04-03 → now) | 117 | 114. The whole list went from 282 to 235 |
| Largest files (lines) | `lms/http/schemas.ts` 16,928; `report-presentation.ts` 1,956; `marking-workspace.tsx` 1,156; `web-auth` about 830 (the brief's figures) | `assessment-workflow.ts` 1,941; `report-presentation.ts` 1,956; `marking-workspace.tsx` 1,156; `web-auth` 326, largest package |
| Full backend suite | 9,661 pass in 1 h 50 min (Phase 3) | 9,726 pass, 0 fail, in 49 min; neither time on a quiet machine (`04-HARNESS.md`) |
| Accepted risks | R-08-04, R-08-36, R-08-50 open | R-08-36 narrowed (ADR 0014); R-08-04 and R-08-50 stay open by decision (D-04 and the deferred list) |

Most of the drop in duplicated source is the schema data, which held 7,257 duplicated lines in Phase 1. The rest is the merged pairs of 04-04 to 04-11.

## Documents and notices

- `ROADMAP.md`, `REQUIREMENTS.md` and `STATE.md` record the close. ARCH-03 is partial until CI runs.
- The Phase 4 notice in the `csrm`, `lms`, `iam` and `demo` STATE files now says what moved.
- `04-HANDOFF.md` is marked superseded.
