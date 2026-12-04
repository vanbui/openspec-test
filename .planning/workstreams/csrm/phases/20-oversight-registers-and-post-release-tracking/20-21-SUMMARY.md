---
phase: 20-oversight-registers-and-post-release-tracking
plan: 21
subsystem: web register views, columns and filters; queue and list filters; Used in panels and list counts
tags: [web, D-22, D-23, D-24, D-29, X-59, X-61, X-62, X-65, RISK-03, ADMIN-06]
status: complete
metrics:
  completed: 2026-12-02
actuals:
  tasks: 3
---

# 20-21 Summary: the register's views and filters, the queue and lists by type, and Used in

## Commits

- **Task 1** (register views): `26e2e7f1`, `4208025e`, `6e2bf0af` RED, `6334ad7d`, `18f8b560` GREEN, `0c5d587b`, `7ae98728` (the shared loader, the operator's ruling).
- **Task 2** (filters): `9fe7c24e` RED, `56f551b3` GREEN.
- **Task 3** (Used in):
  - `394c9d9b` RED, `5379c521` GREEN, `8db0dde6` specs, `15155c0b`, `5a33f7c8`;
  - on this host: `6de5bd9f`;
  - for P20-E6: `b1856e08` RED, `1774226f` GREEN;
  - for P20-E5: `7500d8aa` (the budget) and `b887a37b` (the gate amendment, `PHASE_20_GATE`);
  - the report print fix: ``4e25d637`` RED, `6b935ddc` GREEN.
- **Docs:** the `docs(20-21)` progress commits through `af29b309`. `20-21-PROGRESS.md` holds the session-by-session detail.
- **Operator commits in the tree since Task 3** (not this plan's): `dd34b66b`, `68bc72bf`, `00e4b9f5`, `052f098d`.

## What now exists

- **Register views** (D-23; X-59, X-61): the `View: {name}` pill loads Phase 18's menu on demand through the one shared loader (`views-menu-loader.ts`), under the `risk-register` key.
  - Built-in views:
    - **Standard:** Phase 11's eight columns.
    - **Project and BAU:** Standard's columns, then Assessment type, Division and Business unit; residual rating high to low.
    - **Accepted risks:** released, open and accepted, with Decided by, Authority, Review by, Decision review and Assessment type, review date soonest.
  - Analysts' personal and shared views; the last view used is remembered per browser and falls back to Standard.
  - A view writes its filters and sort into the address, so figure links open exact sets.
- **Columns:** Assessment type, Division, Business unit, Progress, Resolve by, Decision review, Closed on, Decided by, Authority and Review by are offered in Columns. The Treatment status cell shows X-62's caption (wrapping at `max-w-28`), and a closed row reads `Closed {date}`.
- **Filters** (D-22, D-24): Assessment type (with Not set), Division and Business unit, Control and Risk Type, Progress and Decision review, with chips. They sit in More filters and the phone sheet, which load on demand. Due state offers `No resolve date` and `Not tracked`.
  - The queue filters by type, division, business unit, Information system and Information asset.
  - The analyst's Risk assessments list shows Assessment type with its filters, and its three chip-only filters get controls (Assigned to, Contest points, Peer approval). The Requestor's list gains none.
- **Used in** (X-65; ADMIN-06): every system, asset, control and Risk Type page shows where it is used. Every figure links to its list with an equal total. The panel has its loading, empty and error states, and the reference lists gain `Requests` and `Open risks` columns.

## Verification

**Task 1's and Task 2's verifies** passed on the earlier host (`EXIT=0`; see `20-21-PROGRESS.md`):
- Task 1: vitest 824/824, with the Risks route at 299,620 after the shared-loader ruling.
- Task 2: web 9,874/9,874, with the Risks route at 299,995 under P20-E4's floor of 300,000.

**Task 3's verify on this host** used `$S/21-T3-verify.sh`, rebuilt from the plan with P20-E3's `--first-parent` walk and P20-E4's `300000`. `apps/backend/dist` and `.tmp/tests-dist` were deleted first.
- **Run 1:** web 9,886/9,886; typecheck, the style check and lint clean. The two specs had 1 failure: `VIEW_PROJECT` lost its first press before the page hydrated (fixed in `6de5bd9f`).
- **Run 2** (`6de5bd9f`): web 9,886/9,886; the two specs 17/17 (2.8 min). The full detached run took 52.2 min: `E2E expected=359 unexpected=2 flaky=0 skipped=43 allowed=0 listed=0`. The two failures led to rulings P20-E5 and P20-E6:
  1. the Risks route at 300,175 (`HEADROOM_FAIL`);
  2. the pinned print check, which expected 8 register columns and found 9.
- **After the rulings**, the targeted re-verify `$S/21-T3-reverify.sh`, as the pilot directed, ran:
  - forms 1, 3 and 5 (first-parent);
  - the web suite, typecheck, the style check and lint;
  - `performance.spec.ts`, `design-system-conformance.spec.ts` and `risk-register-workflow.spec.ts` in both projects;
  - form 14 with the Risks route at 460,000;
  - form 17 from `PHASE_20_GATE`'s copy;
  - the clean tree.
- **Re-verify run 1:** web 9,887/9,887; targeted 35 passed, 1 failed. The print check failed on the risk-exposure report's section table 3 at 718px: 20-20's by-type tables hid themselves in print below 768px. Fixed test-first (`report-table.tsx`: print keeps the table and drops the cards).
- **Re-verify run 2:** `EXIT=0` at `6b935ddc` (5.9 min): web 9,888/9,888 (349 files); typecheck, the style check and lint clean; `TARGETED expected=39 unexpected=0 flaky=0 skipped=0`; every form 14 route within its limit; form 17 `lms-fixed-inputs` and `e2e-helpers` pass from `PHASE_20_GATE`'s copy; the tree clean.

**Route figures** (form 14, re-verify run 2):

| Route | Task 2 verified | Re-verify run 2 | Limit |
|---|---|---|---|
| `/app/review/assessments/{documentId}/risks` | 299,995 | 300,170 | 460,000 (P20-E5) |
| `/app/risks` | 289,309 | 289,453 | 300,000 |
| `/app/requests/{documentId}` | 283,361 | 283,504 | 300,000 |
| `/app` (both actors) | 234,424 | 234,541 | 300,000 |
| `/app/risks/{documentId}` | — | 270,813 | 295,000 |
| `/app/review/assessments/{documentId}` | — | 414,989 | 455,000 (form 14) |
| `/app/admin/controls` | — | 265,839 | 300,000 |
| `/app/reports/risk-exposure` | — | 279,879 | 300,000 |
| `/app/my-risks`, `/app/my-risks/{documentId}` | — | 278,400, 267,726 | 300,000 |

Task 1's figures before and after GREEN, and Task 2's, are in `20-21-PROGRESS.md` (Risks route 299,562 → 299,904 at `18f8b560`, then 299,619 with the shared loader; Task 2 299,619 → 299,995; `/app/risks` 296,863 → 292,271 → 289,309).

The full Playwright run is repeated by 20-22 Task 3's verify and by the phase gate (20-23 Task 3).

## Deviations and executor decisions (pending the pilot)

1. **The pilot's rulings.** Ruling P20-E4 (the Risks route's floor at 300,000) is applied, and so is P20-E3's merge walk.
   - **P20-E5 is a budget change for the operator's review.** The Risks route has its own budget, 460,000 bytes (Inherent: Phase 18's risk table), in `performance.spec.ts` and the baseline record. The frozen gate is amended once (`b887a37b`) to admit only that entry.
   - **P20-E6 departs from 20-UI-SPEC §6.1's Standard row.** Standard keeps Phase 11's eight columns, and Assessment type is offered in Columns and on in the type views. The departure is noted in the UI-SPEC row.
2. **Verify substitutions:**
   - Task 1's grep for the menu import reads the shared loader (approved).
   - Task 3's verify reads `PHASE_20_GATE` for form 17 after P20-E5.
3. **Files outside the plan's list**, approved by the operator on 2026-12-01:
   - Task 1: `risk-table.tsx`.
   - Task 2: `risk-relation-combobox.tsx`, `risk-actions.ts`, `risk-register-loading.tsx`, the register, Requests and Assigned to me pages, `request-service.ts`, `export-actions.ts` and three test mocks.
   - Task 3: `report-table.tsx` and its test, 20-20's component, fixed at its source because the pinned print check reaches it.
4. **Test waits raised to 15 s** under parallel runs: `6334ad7d` and `15155c0b` (test only).
5. **Task 1 decisions:**
   - Empty date and person cells read `Not provided`.
   - An unworded decision review leaves its cell empty.
   - The register imports only the label maps of `treatment-status-presentation.ts`.
   - The views pill is hidden below 768px, as Phase 18's is.
6. **Task 3 decisions:**
   - Used in has no per-type description.
   - The Under assessment row uses 11's approved name.
   - Control status rows link their header.
   - `usage-panel.test.tsx` compares hrefs as text.
7. **Carried to 20-23** (the operator's 2026-12-01 rulings): the vocabulary's `No resolve date` for `treatmentDueState`, and the `risk-assessments` export view's type, division and business-unit columns.
8. **Tooling note:** `gsd-tools state.add-decision --ws csrm` rewrote STATE.md's frontmatter (progress zeroed, `total_plans` 382). The decisions were added by hand, and the tool's change was discarded.
