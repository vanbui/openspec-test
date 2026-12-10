---
phase: 21
review: 21-REVIEW.md
review_recorded: 3791114a8
also_dispositioned: [21-SECURITY.md (U-1 to U-3, R-1 to R-5), 21-UI-REVIEW.md]
date: 2026-12-05
total_code_review: 21
fixed: 10
fixed_test_only: 2
fixed_in_part: 1
deferred: 2
accepted: 5
not_actioned_info: 1
open: 0
status: complete (dispositions pending the pilot's confirmation)
---

# Phase 21 post-execution review disposition

The verify:post pass reviewed Phase 21 in four lanes: the code review (`21-REVIEW.md`: 0 Critical, 0 High, 5 Medium, 10 Low, 6 Info), the security audit (`21-SECURITY.md`: SECURED, 72 of 72 threats closed, 3 accepted), the Nyquist audit (`21-VALIDATION.md`, `392499e31`: compliant, no gaps) and the UI review (`21-UI-REVIEW.md`: 18/24, 3 Medium). The three review files were recorded unedited in `3791114a8`. Every fix is test-first; each pass's return is in the worker's scratchpad (`$S/worker21/post/fix-<ID>-return.md`).

| Pass | Range | Commits | Scope |
|---|---|---|---|
| **BE** | `3791114a8..aa63f6956` | 22 | MD-01, MD-03, MD-04 (part), MD-05, LW-01 to LW-05, LW-07, LW-09, LW-10 |
| **W** | `aa63f6956..d841b1ffa` | 15 | MD-02, UI-1 to UI-3, security U-2, three UI Low findings, one UI Info finding |

Every disposition below is the worker's, pending the pilot's confirmation.

## Code review (`21-REVIEW.md`)

| ID | Sev | Disposition | Commits | Note |
|---|---|---|---|---|
| MD-01 | M | Fixed | `b32f0aaa8`, `e5b5732d7` | The draft persist's stage row is stamped at its commit (inside the transaction, after the request lock); the recorder clamps a lagging act to the latest row's `enteredAt`, so `enteredAt` is non-decreasing by `sequence`. `docs/contract-gaps/phase-21-stage-history.md`'s recorder rule 5 and its `assessment-drafted` row were reworded to say so (2 lines; its approval section untouched; the gate's `records` group holds). **The pilot should confirm that wording change to an approved record.** |
| MD-02 | M | Fixed | `a1b89d054`, `64605445e` | `With the Security Analyst for N days` uses the stage time only in `intake`, `drafting` or `rework` (the analyst-held stages in record 1's stage table); otherwise the existing submitted-age line. Timing from when the analyst became the holder would need a new contract field: not done. |
| MD-03 | M | Fixed | `22820b39a`, `724af6ef5` | Both parsers take any stored provider name, 1 to 200 characters, bound as an exact value. The records path's `provider` parameter is a Phase 21 delta key, so its spec pattern became `minLength 1, maxLength 200` without a before-image. |
| MD-04 | M | Fixed in part; rest deferred | `0374e5a03`, `e4d86ca4e` | Done: `laterCompletedIndex` (O(n)); queue ageing is one grouped read per table (12 queries to 4). Deferred to Phase 22's plan check: reading the seven stages' episodes in one query (needs a window function per stage cap), a database index on the stage history's request link and sequence (a migration: G-6), and caching the leadership view. |
| MD-05 | M | Fixed | `04b6006e8`, `bf86b4422` | AI health months and operation × provider groups are counted in SQL over the same bound windows as their lists, so they equal their lists above the read cap; the proposal outcomes still fold the capped read and their lists read the same runs. Days to first answer reads the in-scope acceptance rounds before the cap. |
| LW-01 | L | Fixed | `ebf4b9756`, `735a68078` | Widget read failures log a warning with the widget and error name only. |
| LW-02 | L | Fixed | `6c9228489`, `19d826b54` | The first intake is read only from a request's sequence-1 row, else its submission date (the earlier-of rule would contradict an approved existing case). |
| LW-03 | L | Fixed | `e01459d44`, `33b43c6e7` | A closure date set after the latest reopen, with no row, closes the risk in the trend from its day. |
| LW-04 | L | Fixed | `1c7abdc04`, `7de4f749e` | The heat-map fold trims spaces only, as the register's SQL `TRIM` does, so a cell equals its list. |
| LW-05 | L | Fixed | `dacd24a34`, `a458689bb` | One `today` per queue read and per queue export. |
| LW-06 | L | Deferred | none | The faithful fix serves `notRecorded` per ageing table, a new contract key. Proposed as a follow-up amendment item for Phase 22's plan check. |
| LW-07 | L | Fixed | `06cb18487`, `b10947668` | The report index lists `ai-assistance` only when the granted state carries the run read. Closes security R-3. |
| LW-08 | L | Deferred | none | A unique `(request, sequence)` index and a required request link need a schema change or migration (G-6). The recorder's lock plus `FOR UPDATE` remains the control. Proposed as a follow-up amendment item. Security R-4 stays recorded. |
| LW-09 | L | Fixed (test only) | `6c1cfb7ce` | The records integration test stays in one UTC day and fails loudly if the day rolls over. |
| LW-10 | L | Fixed (test only) | `aa63f6956` | The metrics journey raises its own request and asserts the pick-up strictly. |
| IN-01 | I | Accepted | none | `pairEpisodes`, `laterCompletedForTarget` and the AI group helpers stay as test oracles. |
| IN-02 | I | Accepted | none | Six `wholeCount` copies: a tidy-up for a later phase. |
| IN-03 | I | Accepted | none | `IN_SCOPE_REQUEST_STATUSES` in three modules: a tidy-up for a later phase. |
| IN-04 | I | Accepted | none | Shared chunk constants: harmless today. |
| IN-05 | I | Accepted | none | Every request edit runs through the recorder by design (D-01, record 1). |
| IN-06 | I | Not actioned | none | The type-row narrowing's null mapping is correct; a comment would help. |

## Security audit (`21-SECURITY.md`)

Verdict SECURED; no open threat.
- **U-1** (the service identity's queue read gains the new filters): accepted by the pilot in P21-E3.
- **U-2** (a `?key=` overriding the route's key on the records page): fixed in `55a878a77`, `01d1524f5`; any address `key` now reads as the stale-link state with no read.
- **U-3** (Strapi admin can edit stage rows): accepted, as for every earlier append-only CSRM type; administrators only.
- **R-1** (the P21-E9 test's Playwright run): covered by the final gate.
- **R-2** (nothing in the phase has run on PostgreSQL, R-08-37): stays recorded.
- **R-3**: closed by LW-07. **R-4**: LW-08, deferred. **R-5**: follow-up amendment item 11.

## UI review (`21-UI-REVIEW.md`)

| Finding | Sev | Disposition | Commits |
|---|---|---|---|
| UI-1 matrix tints and sparkline marks lost in print | M | Fixed with print utilities on the cells and marks; `globals.css` unchanged and no CSS file added | `a7597fc52`, `c12055759` |
| UI-2 heading order in the leadership view's empty queue ageing | M | Fixed: `emptyHeadingLevel`, `h5` there, `h3` on Home and Cycle times | `2061dd704`, `0963c46a5` |
| UI-3 card padding 16px below 640px | M | Fixed on the leadership, report-section and KPI tile cards and their skeletons. The shared KPI tile also pads 16px on phones on Home and the register summary | `153f948e3`, `3a6c19152` |
| Doubled `Newest {k} only.` | L | Fixed | `a9d778f88`, `1a0cb70a2` |
| Partial-month legend hidden on phones | L | Fixed | `a9d778f88`, `5fdf16304` |
| Ageing table has no named scroll region | L | Fixed, named from the approved caption | `a9d778f88`, `e583f2b5a` |
| `No failed AI runs` typed as first use | I | Fixed | `d841b1ffa` |
| Matrix axis headers not micro-labels | L | Not fixed: the micro-label overflows the phone matrix's first column at 375; recording the exception in X-69 is a contract decision | none |
| `text-heading-sm` on the report cards | L | Rejected: the design direction declares it for card and panel titles | none |
| A bare `Not available` with no reason | L | Deferred: a reason needs new copy (pilot amendment) | none |
| Two wordings for one throughput statistic | L | Deferred: rewording an approved tile needs a ruling | none |
| One failed read blanks all four Summary tiles | L | Accepted: §3.2 treats the summary as one section | none |

## The gate after the fixes

The full gate (21-18 Task 4's verify, byte for byte) ran at `d841b1ffa` and ended `EXIT=0`: `GATE_STATIC_PASSED`; api:check, typecheck, lint (0 style violations over 1,022 files); web 374 files, 10,540 tests; Strapi 7,865 tests, 7,802 passed, 0 failed, 63 skipped; Playwright `E2E expected=381 unexpected=0 flaky=0 skipped=40 allowed=0 listed=0`; every form 14 route within its limit (`/app` 239,972; `/app/reports` 267,224; report routes 276,203; `/app/risks` 285,981); a clean tree.

Human checks still owed (`21-VERIFICATION.md`): the leadership view printed to A4 PDF and to paper, and the residual matrix with NVDA.
