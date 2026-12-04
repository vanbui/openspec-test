# 20-20 progress (in progress, 2026-11-30)

20-20 is not complete. This file records what has landed and what is left; the SUMMARY is written when the plan completes.

## Landed

- **Task 1** (`803215cf` RED, `58a38864` GREEN): `components/csrm/suggestion-field.tsx` (X-67 combobox, `In use`, up to eight values, debounced, last request wins, Escape keeps the text, the hint `Choose a value in use, or type a new one.`); `listRequestFieldSuggestions` (server-only, `GET /v1/request_field_suggestions`) with `requestFieldSuggestionsResponseSchema` in the parity guard; `suggestRequestFieldValuesAction` (`[]` on a bad input, refusal or failure); the request form's Division and Business unit. Verified: suggestion-field 6, requests feature, parity and `src/lib/performance` guards (19 files, 1,088 passed); typecheck clean.

## Task 2 landed (2026-11-30)

`9680571f` (the reports by type, scope filters, phone cards and switched copy; the vocabulary's report columns in sentence case, web and Strapi copies) and `test(20-20)` (the backend export pin and the served-operations inventory). Verified: reports, exports, requests and dashboard tests and every `src/lib`, `src/components` and `app` guard (4,800+ passed; the boundary guard caught the filter row in the loading chain, so the page passes it to the frame as a slot); backend `exports.integration`, `export-vocabulary.unit`, `export-pipeline.unit`, `analyst-reports.integration` and `served-operations.integration` green. The status links still send the stored values (`Not Started`), only the labels changed.

## Left

1. ~~Task 2~~ landed above. Was: the reports' filter row (`report-filters.tsx`: Assessment type select, Division and Business unit suggestion fields, chips, Clear filters) on risk exposure and assessment throughput; `report-service.ts` passes the filters; `Residual rating by assessment type` (after Residual rating by treatment status) and `Released by assessment type` (after Released per month) from 20-11's `reportSectionCopy` only; `report-table.tsx` phone card lists; the switched-rule copy in `report-copy.json` and `treatment-performance-report.tsx` (`Overdue is set by each treatment’s resolve date.`, `Tracked treatments … Released Risks only.`, `No resolve date`, sentence-case statuses).
2. **Task 3**: `analyst-insights.spec.ts` report descriptions and a residual-by-type figure link; E-1.
3. ~~The served-operations inventory~~ written. Was: needs `SERVED_OPERATIONS_WRITE=1 pnpm --dir apps/backend served-operations:write` (then the check run) for the new web caller of `GET /api/v1/request_field_suggestions`; `served-operations.integration` fails until then.
4. Form 17's two groups before the last commit; the SUMMARY; STATE and ROADMAP.

## Task 3 (2026-11-30, in progress)

- `59f53cf5`: the insights spec lists Residual rating by assessment type, checks one by-type figure opens an equal register list, and reads the resolve-date due state copy and `No resolve date`.
- The first run (insights and performance, desktop) found two failures:
  - **The frozen e2e helper `helpers/requests.ts:55`** fills `textbox 'Division'`. The suggestion field had `role="combobox"`.
  - **The throughput spec's section count** did not include Released by assessment type.
- Both fixed in `fix(20-20)`. The field stays a textbox with `aria-autocomplete="list"`, `aria-controls` and `aria-activedescendant`, and without `aria-expanded`, which a textbox may not carry (executor decision, pending the pilot). Specs `requestor-request-workflow`, `ai-context-provenance`, `request-attachments` and `questionnaire-generation-workflow` also find Division as a textbox, and are unchanged.
- Rerun in flight: `analyst-insights`, `performance` and `requestor-request-workflow` (both projects), log `$S/e2e-1820b.log`. Then form 17's two groups, the SUMMARY, STATE and ROADMAP.

## Executor decisions so far, pending the pilot

1. The suggestion field is a textbox owning a listbox, not `role="combobox"`, because the e2e helpers are frozen (above).
2. `reportSectionCopy.releasedByAssessmentType` gains a description: `ReportSection` requires one, and 20-11's copy had none.
3. The switched-rule copy lives in `reportSectionCopy` (20-11's single source) rather than `report-copy.json`. `report-copy.json` keeps only the index descriptions.
4. The report charts' bar links are not scoped by the filters. Their tables' links are, and every chart is backed by its table.
