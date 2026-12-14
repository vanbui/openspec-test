---
phase: 22-admin-role-and-configurable-lists
plan: 30
subsystem: web
status: complete
tags: [nextjs, reference-data, asset-owner, change-history, analyst-filters, divisions, forward-effect, readiness, retention, playwright]

requires:
  - phase: 22-22
    provides: "list-options.ts (zod-free), the reference lists' read and manage split, the Administration detail header's action slot"
  - phase: 22-07
    provides: "readiness `follows`, `executiveApproverNotNeeded`, the acceptance round's `criteria` and `criteriaDifferFromCurrent`"
  - phase: 22-17
    provides: "the request form metadata's divisions and business units (`getRequestFormMetadata`)"
provides:
  - "The Admin names an Information Asset's Owner (picker with hint) and the asset list and phone cards show it"
  - "The Admin's History sheet on each reference detail (Risk Type, Control, Information System, Information Asset)"
  - "UsagePanel's plain mode for the Admin, captioned `Security Analysts open these lists.`"
  - "list-options.ts: listFilterOptions, divisionFilterEntries, businessUnitFilterEntries, NOT_ON_THE_LIST"
  - "SuggestionField `lists` mode: the Admin's divisions and business units grouped active, retired, then `Not on the list`; loadRequestListsAction"
  - "Readiness `Follows the current {setting}.` captions and `No executive approver needed` with Clear and Undo"
  - "The acceptance round's criteria line and the files section's retention line"
affects: [22-23, 22-24, 22-25]

actuals:
  tasks: 3
  commits: 8

tech-stack:
  added: []
  patterns:
    - "A free-text filter backed by an Admin list reads the list once on open, groups it, and falls back to the in-use suggestions when the read fails"

key-files:
  created: []
  modified:
    - apps/csrm/src/components/csrm/usage-panel.tsx
    - apps/csrm/src/components/csrm/usage-panel.test.tsx
    - apps/csrm/src/features/administration/administration-workspace.tsx
    - apps/csrm/src/features/administration/administration-form.tsx
    - apps/csrm/src/features/administration/administration-workflow.test.tsx
    - apps/csrm/app/(app)/app/admin/[collection]/new/page.tsx
    - apps/csrm/app/(app)/app/admin/[collection]/[documentId]/page.tsx
    - apps/csrm/src/features/lists/list-options.ts
    - apps/csrm/src/features/lists/list-options.test.ts
    - apps/csrm/src/components/csrm/suggestion-field.tsx
    - apps/csrm/src/components/csrm/suggestion-field.test.tsx
    - apps/csrm/src/features/requests/request-actions.ts
    - apps/csrm/src/features/risks/risk-register-more-filters.tsx
    - apps/csrm/src/features/risks/risk-register.test.tsx
    - apps/csrm/src/features/reports/report-filters.tsx
    - apps/csrm/src/features/reports/risk-trend-report.test.tsx
    - apps/csrm/src/features/reports/cycle-times-report.test.tsx
    - apps/csrm/src/features/reports/ai-assistance-report.test.tsx
    - apps/csrm/src/features/reports/reports-pages.test.tsx
    - apps/csrm/src/features/reports/report-views.test.tsx
    - apps/csrm/src/features/assessments/assessment-list.tsx
    - apps/csrm/src/features/assessments/assessment-list.test.tsx
    - apps/csrm/src/features/assessments/assessment-review-workflow.test.tsx
    - apps/csrm/src/features/review/review-panel.tsx
    - apps/csrm/src/features/review/review-panel.test.tsx
    - apps/csrm/src/features/acceptance/acceptance-round-panel.tsx
    - apps/csrm/src/features/acceptance/analyst-acceptance.test.tsx
    - apps/csrm/src/features/attachments/files-section.tsx
    - apps/csrm/src/features/attachments/files-section.test.tsx

key-decisions:
  - "History is the Admin's only (D-12), rendered in the Administration detail header in place of the UI-SPEC §4.1 analyst History"
  - "The analysts' division and business unit filters read the request form metadata through a Server Action, once per field, on open; the filter query is unchanged (rulings 26, 33)"
  - "A cleared executive approver leaves readiness at once and counts as met until the page's next read"

requirements-completed: [ADMIN-07]

completed: 2026-12-12
---

# Phase 22 Plan 30: The Admin's reference ownership and history, list-backed analyst filters, and the forward effect where analysts work Summary

**The Admin names an Information Asset's owner and reads each reference record's history; analysts' division and business unit filters come from the Admin's lists; and readiness, acceptance rounds and files say which configuration they follow (D-11, D-12, D-17, D-19, D-25; 22-UI-SPEC §4.1, §4.3, §6.6, §6.7, §7.4).**

- **Reference ownership and history (§4.1, §4.3).**
  - The Information Asset form gains `Owner` (an active-user picker) after Location, hinted `The person accountable for this asset.`. A seeded owner that is no longer active reads `{name} (inactive)`; a missing name reads `Name not available`. A reader sees the field disabled.
  - The asset list's columns are `Name`, `Owner`, `Classification`, then today's. A missing owner or classification reads `Not provided`. Each phone card adds `Owner: {name} · Classification: {value}`.
  - The Admin's detail header (edit mode) gains `History`, opening the shared change history sheet for `risk-type`, `control`, `information-system` or `information-asset`. Readers get none.
  - The Admin's usage panel is plain counts captioned `Security Analysts open these lists.`; analysts keep the links.
- **List-backed analyst filters (§7.4).**
  - `Division` and `Business unit` on the risk register's More filters, the report filters and the assessment queue open a listbox named by the field. It lists the Admin's active entries, then retired ones as `{name} (retired)`, then a `Not on the list` group of values recorded on records but absent from the lists.
  - Business unit lists the chosen division's units, or every division's units grouped by division (a retired division's group reads `{name} (retired)`).
  - The lists are read once per field on open, by `loadRequestListsAction` (the request form metadata). A failed read falls back to the `In use` suggestions. The filter query is unchanged.
- **Forward effect (§6.6, §6.7).**
  - A readiness item with `follows` reads, after its line, `Follows the current {risk appetite|rating bands|peer review setting}.` in `--text-caption`. An item with `follows: null` reads nothing.
  - `No executive approver needed` reads `{risk number} names an executive approver the current risk appetite no longer needs.` (or `{k} risks name …`), with an outline small `Clear` per risk named `Clear the executive approver on {risk number}`. Clear sends `{ riskId, approverId: null }`, removes the item at once and toasts `Cleared the executive approver on {risk number}.` with Undo, which sends the returned `previousApproverId`. A refused Clear or Undo rolls back with `executiveApproverRefusal`'s copy.
  - The acceptance round panel reads `This round follows the risk criteria as they stood when it opened on {date}. The next submission uses the current criteria.` only when `criteriaDifferFromCurrent` is true.
  - The files section reads `Files are kept for {n} years after the request closes.` from `meta.retentionYears`.

## Task Commits

1. Task 1:
   - `9b87490e7` test(22-30): pin the asset owner, History and plain usage
   - `63d538d0e` feat(22-30): let the Admin name asset owners and read reference history
2. Task 2:
   - `57053022c` test(22-30): pin list-backed analyst filters
   - `545b7cb48` feat(22-30): build analysts' division and business unit filters from the Admin's lists
3. Task 3:
   - `bc4bedfae` test(22-30): pin the forward effect where analysts work
   - `f544a5bf1` test(22-30): give the analyst review workflow's request actions mock the lists read
   - `8f8931399` feat(22-30): show analysts which configuration their readiness, rounds and files follow

| RED commit | Failed |
| --- | --- |
| Task 1 | 7 of 104 |
| Task 2 | 12 of 835 (list-options impl stashed for the run) |
| Task 3 | 8 of 124 (3 files) |

## Verification

| Run | Result | Counts |
| --- | --- | --- |
| Task 1 verify (`63d538d0e`) | EXIT=0 | Vitest 197/197 (7 files); typecheck, style check (0 violations, 1,136 files), lint |
| `served-operations:write` (before `545b7cb48`) | EXIT=0 | only `generatedAt` changed; reverted, not committed; `lms` unchanged |
| Task 2 verify (`545b7cb48`) | EXIT=0 | Vitest 835/835 (35 files); grading build; tests tsconfig; served-operations integration 16/16 |
| Full web suite (before `8f8931399`) | EXIT=1, then fixed | 4 failed in `assessment-review-workflow.test.tsx`: its `request-actions` mock lacked `loadRequestListsAction` (from Task 2). Fixed in `f544a5bf1` (89/89) |
| Task 3 verify (`8f8931399`), first run | EXIT=1 | Every check passed: Vitest 533/533 (24 files); full web suite 377 files, 10,964 tests; typecheck, style, lint; copy greps; form 17; Playwright performance 35/35; 28 ROUTE_BYTES within limits. Only the final clean-tree check failed, because this SUMMARY's draft was untracked in the tree |
| Task 3 verify rerun (`8f8931399`, draft moved out) | EXIT=0 | Vitest 533/533 (24 files); full web suite 377 files, 10,964 tests; typecheck, style, lint; copy greps; form 17 (`lms-fixed-inputs`, `e2e-helpers` from `PHASE_22_GATE`'s copy); Playwright performance 35/35; 28 ROUTE_BYTES within limits |

No Strapi source, content type, LMS-owned file, gate or approved copy changed. `PHASE_22_GATE` did not move.

## Route bytes (E-1, form 14)

The "before" figures are 22-22 Task 3's verify rerun at `1bf4e52a0`, whose route sources are identical to this plan's start (`89ade7809`; only docs commits between). A RED commit cannot build, because `next build` type-checks test files.

| Route, actor | Before (`1bf4e52a0`) | Task 3 verify (`8f8931399`) | Change |
| --- | --- | --- | --- |
| `/app`, Requestor | 241,870 | 240,859 | -1,011 |
| `/app`, Security Analyst | 241,870 | 240,859 | -1,011 |
| `/app/requests`, Requestor | 282,668 | 281,657 | -1,011 |
| `/app/requests/{documentId}`, Requestor | 285,804 | 284,775 | -1,029 |
| `/app/review/assessments/{documentId}`, Security Analyst | 416,928 | 414,896 | -2,032 |
| `/app/review/assessments/{documentId}/risks`, Security Analyst | 302,314 | 301,300 | -1,014 |
| `/app/risks`, Security Analyst | 287,870 | 286,859 | -1,011 |
| `/app/risks/{documentId}`, Security Analyst | 276,428 | 275,414 | -1,014 |
| `/app/reports/risk-exposure`, Security Analyst | 278,167 | 278,254 | +87 |
| `/app/assessments/{documentId}`, Requestor | 286,937 | 285,925 | -1,012 |
| `/app/my-risks`, Secondary Requestor | 280,756 | 279,745 | -1,011 |
| `/app/my-risks/{documentId}`, Secondary Requestor | 288,681 | 287,667 | -1,014 |
| `/app/risks?display=heat-map`, Security Analyst | 287,870 | 286,859 | -1,011 |
| `/app/reports/cycle-times`, Security Analyst | 278,167 | 278,254 | +87 |
| `/app/reports/{reportKey}/records`, Security Analyst | 271,058 | 270,047 | -1,011 |
| `/app/reports/risk-trend`, Security Analyst | 278,167 | 278,254 | +87 |
| `/app/reports/ai-assistance`, Security Analyst | 278,167 | 278,254 | +87 |
| `/app/reports`, Security Analyst | 269,118 | 268,107 | -1,011 |
| `/app`, Admin | 241,870 | 240,859 | -1,011 |
| `/app/admin/role-holders`, Admin | 277,263 | 277,249 | -14 |
| `/app/admin/change-log`, Admin | 273,227 | 272,216 | -1,011 |
| `/app/admin/configuration`, Admin | 247,954 | 246,943 | -1,011 |
| `/app/admin/configuration/risk-scale`, Admin | 272,475 | 273,074 | +599 |
| `/app/admin/configuration/risk-appetite`, Admin | 272,475 | 273,074 | +599 |
| `/app/admin/configuration/review-policy`, Admin | 257,334 | 257,933 | +599 |
| `/app/admin/configuration/ai-data-policy`, Admin | 257,334 | 257,933 | +599 |
| `/app/admin/configuration/record-retention`, Admin | 257,334 | 257,933 | +599 |
| `/app/admin/divisions`, Admin | 255,622 | 254,610 | -1,012 |

- **Within limits.** All 28 routes are within their limits, with no `HEADROOM_FAIL` or `FLOOR_STOP`. No budget or override changed.
- **Most routes measure about 1,014 bytes lower** than at `1bf4e52a0`, with the same small offset on routes this plan never touched (`/app/my-risks`, `/app/admin/change-log`). That points to a shared-chunk change rather than this plan's code; it was not traced chunk by chunk.
- **`/app/review/assessments/{documentId}`** carries Task 3's readiness work and still measures 2,032 bytes lower (414,896).
- **The report routes** (+87) carry the list-backed filters. **The five configuration routes** (+599) share `SuggestionField` or `list-options.ts` through their chunk graph.
- **The first verify run** (`t3-run1.log`) measured within ±9 bytes of these figures.

## Deviations from Plan

1. ⚑ **Files outside the plan's list:**
   - the two admin pages (`searchOwners` for the asset form; `plain` for the Admin's usage);
   - the mock-only `loadRequestListsAction` additions to `cycle-times-report.test.tsx`, `ai-assistance-report.test.tsx`, `reports-pages.test.tsx`, `report-views.test.tsx` and `assessment-review-workflow.test.tsx` (the last in its own commit `f544a5bf1`, after the full web suite found it).
2. **`administration-service.ts` and `served-operations.json` are unchanged.** The asset owner rides the existing save; the analysts' lists read an operation the web already calls, so the write changed only `generatedAt`.
3. ⚑ **History is rendered in `AdministrationForm`'s header**, through the workspace's `ReferenceHistory`, for the Admin only in edit mode. UI-SPEC §4.1 also lists History for analysts; the plan's D-12 keeps it the Admin's.
4. ⚑ **The asset Owner sits in the Identity section after Location.**
5. ⚑ **The reference lists' usage columns stay linked for the Admin;** only `UsagePanel` goes plain.
6. ⚑ **Copy the UI-SPEC does not give:**
   - the lists-mode listbox is named by the field label;
   - a retired division's group heading reads `{name} (retired)`;
   - one not-needed risk reads `{risk number} names …` (the plan's behaviour), several read `{k} risks name …` (the UI-SPEC's plural);
   - `Files are kept for 1 year …` in the singular;
   - an Undo of Clear that succeeds shows no toast (the item returns).
7. ⚑ **Lists mode opens on click or ArrowDown, not on focus,** and loads once per field instance.
8. ⚑ **The readiness count treats a cleared approver item as met** until the page's next read; the item's served label heads its row.
9. ⚑ **The first Task 3 verify run failed only its clean-tree check,** because the SUMMARY draft sat untracked in the phase folder. The draft was moved out and the verify rerun unchanged: EXIT=0.
10. **The analyst's form-metadata read** relies on the Requestor birthright role's access to the request form metadata.

## Issues

- **Mobile.** Only the desktop project ran; the phone layouts are proven by class only.
- **Undo after a refresh.** Undo restores the approver by id; the name it sends for V2 is the one the page held before the clear.
