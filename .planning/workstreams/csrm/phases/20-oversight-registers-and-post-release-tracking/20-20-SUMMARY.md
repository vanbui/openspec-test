---
phase: 20-oversight-registers-and-post-release-tracking
plan: 20
subsystem: web suggestion field, request form, reports by assessment type with scope filters, the switched-rule copy
tags: [web, D-09, D-22, D-29, X-67, RISK-03]
status: complete
metrics:
  completed: 2026-11-30
actuals:
  tasks: 3
---

# 20-20 Summary: division and business-unit suggestions, and reports by assessment type

## Commits

`803215cf` and `58a38864` (Task 1); `9680571f` and `5414dfe2` (Task 2); `59f53cf5` and the `fix(20-20)` after it (Task 3); progress notes `78e83fd9`, `9c23a16a`, `958a4d35` and `86fa20d5`. `20-20-PROGRESS.md` holds the detail.

## What now exists

- **Suggestion field** (X-67): it keeps whatever is typed, and after one letter lists up to eight values in use under `In use`.
  - The values come through `suggestRequestFieldValuesAction` and the server-only `listRequestFieldSuggestions`, scoped by Strapi.
  - Its hint is `Choose a value in use, or type a new one.`.
  - The request form's Division and Business unit use it.
- **Reports by assessment type:**
  - Risk exposure gains `Residual rating by assessment type`, and throughput gains `Released by assessment type`, both in 20-11's words, with equal-total links and phone card lists.
  - Both reports take the Assessment type, Division and Business unit filters, with chips and `Clear filters`. The read narrows by them, and every table link carries them.
- **Switched-rule copy** (D-09): `Overdue is set by each treatment’s resolve date.`, `Tracked treatments … Released Risks only.`, `No resolve date`, and sentence-case statuses. The export vocabulary's report columns follow, in both the web and Strapi copies. The links still send the stored values.

## Verification (targeted)

- **Web unit:**
  - the reports, exports and requests features, the dashboard and the `src/lib`, `src/components` and `app` guards: 4,800+ passed;
  - suggestion-field, requests and reports: 318/318 after the textbox decision.
- **Backend:** `exports.integration`, `export-vocabulary.unit`, `export-pipeline.unit`, `analyst-reports.integration` and `served-operations.integration` all pass; the inventory is rewritten for the new caller.
- **E2E:** `analyst-insights`, `performance` and `requestor-request-workflow` passed 38/38 after the two fixes.
- **Routes:** all within their limits. `/app/reports/risk-exposure` measures 279,291, the Risks route 299,564 (floor 299,850), and `/app/my-risks` 277,880.
- **Form 17:** `FORM17_OK`.
- **Not run:** the full Playwright and Strapi suites; those are 20-23's gate.

## Deviations and executor decisions (pending the pilot)

1. **The suggestion field is a textbox that owns a listbox,** not `role="combobox"`: the frozen e2e helpers fill `textbox 'Division'`. It carries no `aria-expanded`.
2. **`releasedByAssessmentType` gains a description,** because `ReportSection` requires one.
3. **The switched copy lives in `reportSectionCopy`,** not `report-copy.json`.
4. **The chart bar links are not filter-scoped;** their tables' links are.
5. **Tests and code were committed together in Task 2.** Its RED was not committed apart.
