---
phase: 22-admin-role-and-configurable-lists
plan: 29
subsystem: web, api
status: complete
tags: [nextjs, lists, divisions, business-units, request-form, catalogue, authorization, playwright, frozen-gate]

requires:
  - phase: 22-10
    provides: "GET /v1/assessment_requests/form_metadata (RequestFormMetadata), the DIVISION_NOT_ON_LIST and BUSINESS_UNIT_NOT_ON_LIST 400s with details.field, the E2E list seed"
  - phase: 22-21
    provides: "the Admin's list editor, listRefusal in refusal-copy.ts, the 28-route E-1 measurement"
provides:
  - "request.getRequestFormMetadata and requestFormMetadataResponseSchema (registered for contract parity)"
  - "RequestForm's Division and Business unit selects from the Admin's lists (22-UI-SPEC §7.3), with recorded retired or off-list values kept"
  - "requestListFieldRefusal: §12 AA2's two request-form rows as field errors with the input kept"
  - "the suggestions read narrowed to human Security Analysts (D-19), riding PHASE22_CONTRACT_DELTA with four before-images"
  - "the e2e helpers and five specs choosing from the selects; F-W20 proving the narrowed read"
  - "the frozen gate's requests.ts and response-journey.ts pins; PHASE_22_GATE moved to 7a0689169"
affects: [22-22, 22-25]

actuals:
  tasks: 3
  commits: 8

tech-stack:
  added: []
  patterns:
    - "A recorded list value the lists no longer offer stays selected as `{value} (retired)` or `{value} (not on the list)` and is saved unchanged unless the person changes it"
    - "A Server Action maps a 400 list reason to the field it names, with the value it sent, so the form keeps the input"

key-files:
  created:
    - apps/csrm/src/features/requests/request-list-choices.ts
  modified:
    - apps/csrm/src/features/requests/request-form.tsx
    - apps/csrm/src/features/requests/request-form.test.tsx
    - apps/csrm/src/features/requests/request-service.ts
    - apps/csrm/src/features/requests/request-schema.ts
    - apps/csrm/src/features/requests/request-actions.ts
    - apps/csrm/src/features/requests/request-actions.test.ts
    - apps/csrm/src/features/requests/new-request-page.test.tsx
    - apps/csrm/src/features/requests/request-routes.test.tsx
    - apps/csrm/app/(app)/app/requests/new/page.tsx
    - apps/csrm/app/(app)/app/requests/[documentId]/edit/page.tsx
    - apps/csrm/src/lib/api/refusal-copy.ts
    - apps/csrm/src/features/contract-response-parity.test.ts
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - docs/references/served-operations.json
    - docs/references/idambox-csrm-role-function-api-catalogue.json
    - apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json
    - docs/references/specification.json
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/fixtures/phase22-contract-before.json
    - apps/backend/tests/fixtures/authorization-matrix.ts
    - apps/backend/tests/request-suggestions.integration.test.ts
    - apps/csrm/e2e/helpers/requests.ts
    - apps/csrm/e2e/helpers/response-journey.ts
    - apps/csrm/e2e/request-attachments.spec.ts
    - apps/csrm/e2e/requestor-request-workflow.spec.ts
    - apps/csrm/e2e/questionnaire-generation-workflow.spec.ts
    - apps/csrm/e2e/ai-context-provenance.spec.ts
    - apps/csrm/e2e/risk-curation.spec.ts
    - apps/csrm/e2e/post-release-tracking.spec.ts
    - .planning/workstreams/csrm/phases/22-admin-role-and-configurable-lists/22-gate-static.sh
    - .planning/workstreams/csrm/phases/22-admin-role-and-configurable-lists/22-PLAN-CHECK.md

key-decisions:
  - "The list logic (which entries to offer, where a recorded value goes, when the unit waits) is a zod-free domain module; the §7.3 copy stays in request-form.tsx, as the verify's greps require"
  - "The two pages read the lists on the server with the request and pass them as a prop; a failed read is the page's error state, never an empty select"
  - "Phase 20's closed-delta check now reads its layer through the Phase 22 strip, which restores role.requestor's grant from its base image"

requirements-completed: [ADMIN-07]

completed: 2026-12-12
---

# Phase 22 Plan 29: The request form chooses from the Admin's lists Summary

**The request form's Division and Business unit are now selects of the Admin's lists, AA2's list refusals show at the field, and the suggestions read is the human Security Analysts' alone (D-19, D-24; ruling 23; 22-UI-SPEC §7.3, §12 AA2, UI-D11).**

- **The selects (§7.3).**
  - Division offers `Not set` and the active divisions in list order.
  - Business unit offers `Not set` and the chosen division's active units. It is disabled, with `Choose a division first.` in its description, until a division is chosen.
  - Changing the division clears a chosen unit and announces `Business unit cleared.` in a polite status region.
  - A recorded value the lists no longer offer stays selected as `{value} (retired)` or `{value} (not on the list)`, with `No longer offered. Choose another to change it.` (§7.3's hint), and is saved unchanged unless changed.
  - With no divisions listed, the form says `No divisions are listed yet. Ask the Admin to add them.`.
  - Both are native selects at `min-h-11` on phones. The suggestion field is gone from the form.
- **The reads.** `/app/requests/new` and `/app/requests/{documentId}/edit` read `GET /v1/assessment_requests/form_metadata` through `getRequestFormMetadata` (closed parser, registered for parity). A failed read shows the page's error state. The edit page reads it only after its editability checks.
- **AA2 (§12).** A 400 `DIVISION_NOT_ON_LIST` gives the Division field `“{value}” isn’t on the division list any more. Choose another division.`; `BUSINESS_UNIT_NOT_ON_LIST` gives Business unit `Choose a business unit in {division}.`. Create, update and submit all map them; the input is kept. A 400 without a list reason keeps the old form error.
- **The narrowed read (D-19).**
  - The catalogue Function `function.risk_assessment_requests.field_suggestions_api` names `role.security_analyst` alone, `role.requestor` no longer holds it, and the Function, FunctionApi and operation descriptions say so. Both catalogue copies are byte-identical (`cmp`).
  - Jane, Maya, the risk owner and the Admin get 403; Bob 200, with Phase 20's record rule unchanged.
  - The change rides `PHASE22_CONTRACT_DELTA` with four before-images from the base: the operation description (after `summary`), the Function, the FunctionApi (index 256) and `role.requestor`.
  - Served count and the human-only literal did not move. `served-operations.json` changed only `generatedAt` and the operation's `roleIds`; the `lms` key was unchanged.
  - The analysts' filters (assessment list, risk register, reports) still call the suggestions action, unchanged.
- **The e2e.** Both helpers and the five form specs choose Division and Business unit with `getByRole('combobox', …).selectOption(…)`, values unchanged (`Digital Services›Customer Platforms`, `Corporate›People and Finance`, `Corporate Services›People and Culture`, all on the E2E lists). Post-release-tracking's F-W20 block now proves Jane 403, Maya 403 and Bob 200 on `/v1/request_field_suggestions?field=division&q=PD20`; its draft is gone.
- **The gate.** `requests.ts` pinned at `5a36a0e9b349a975e804ee91dab6094dc1f46a5b7eac0ec1246b42265289d879`, `response-journey.ts` at `361127c0a002080e735c7a9a23be3b2f85e6a3ebba309e129c5ab952cffcbcd1` (replacing 22-04's `be8aaeab…`). `PHASE_22_GATE` moved from `ac7eddc4239ecb23d1cdd744797b66d9e0db2585` to `7a068916946054d1d7edf7852654d23737d70118`.

## Task Commits

1. Task 1:
   - `35139fccb` test(22-29): pin the request form's division and business unit selects
   - `00c7ed7e0` feat(22-29): offer the Admin's divisions and business units on the request form
   - `b9c9d80b3` fix(22-29): keep the request form's list copy in the form module
2. Task 2:
   - `bd030051f` test(22-29): expect the suggestions read for human Security Analysts only
   - `618c0bb24` feat(22-29): narrow the suggestions read to human Security Analysts
3. Task 3:
   - `d70b13ca5` test(22-29): choose division and business unit from the lists in the e2e helpers and specs
   - `7a0689169` chore(22-29): pin the request helpers ruling 23 changes in the frozen gate
   - `668eb6a0e` docs(22-29): record PHASE_22_GATE after the request helpers' pins

Each RED commit failed as intended before its GREEN:

| RED commit | Failed |
| --- | --- |
| Task 1 | 13 of 569 (requests and parity Vitest) |
| Task 2 | 4 of 451 (form 6's targeted list): the matrix row, the 22-29 contract test, the Phase 22 delta-removal test, request-suggestions |

## Verification

| Run | Result | Counts |
| --- | --- | --- |
| `served-operations:write` (before `00c7ed7e0`) | EXIT=0 | form_metadata's `webCallers` gains `request-service.ts`; `lms` unchanged |
| Task 1 verify (`00c7ed7e0`) | EXIT=1 | Vitest 1543/1543, typecheck, style and lint passed; the §7.3 copy greps failed (the copy lived in the domain module). Fixed in `b9c9d80b3` |
| Task 1 verify rerun (`b9c9d80b3`) | EXIT=0 | Vitest 1543/1543 (20 files); served-operations 16/16; Playwright performance 35/35; 28 ROUTE_BYTES within limits |
| `served-operations:write` (before `618c0bb24`) | EXIT=0 | the operation's `roleIds` loses `role.requestor`; `lms` unchanged |
| Task 2 pre-commit runs | two fixes, then pass | see deviation 9 |
| Task 2 verify (`618c0bb24`) | EXIT=0 | Vitest 405/405; form 6 targeted 451/451; form 6b guards 2107 (2094 pass, 13 skipped, 0 fail) |
| Form 17 (`lms-fixed-inputs`, `e2e-helpers` from `PHASE_22_GATE`'s copy at `7a0689169`) | EXIT=0 | |
| Task 3 verify (`668eb6a0e`) | EXIT=0 | the amendment proof (no `PIN_DISAGREES`; the e2e-helpers group fails against the base); Playwright performance 35/35, 28 ROUTE_BYTES within limits; full run 392 passed (55.7 min): `E2E expected=392 unexpected=0 flaky=0 skipped=40 allowed=0 listed=0` |
| Full web suite (`668eb6a0e`) | EXIT=0 | 376 files, 10,897 tests, 0 failed |

No Strapi source or content type, LMS-owned file, `navigation.ts`, `playwright.config.ts`, `risk-owner-journey.spec.ts` or `request-pick-up.spec.ts` changed. The full Strapi suite was not run (the plan's hard rule).

## Route bytes (E-1, form 14)

| Route, actor | Before (22-21 Task 3 verify, `2832bf6c8`) | After (Task 1 verify rerun, `b9c9d80b3`) | Task 3 verify |
| --- | --- | --- | --- |
| `/app`, Requestor, Security Analyst and Admin | 240,818 | 240,820 (+2) | 240,818 |
| `/app/requests`, Requestor | 281,616 | 281,618 (+2) | 281,616 |
| `/app/requests/{documentId}`, Requestor | 284,494 | 284,498 (+4) | 284,494 |

- **The "before" figures** are 22-21 Task 3's verify at `2832bf6c8`, whose route sources are identical to this plan's start (`7df4c7403`; only docs commits between). A RED commit cannot build, because `next build` type-checks test files.
- **Within limits.** All 28 routes are within their limits, with no `HEADROOM_FAIL` or `FLOOR_STOP`. The largest is `/app/review/assessments/{documentId}` at 414,714 (limit 460,000). No budget or override changed. The new and edit pages are not key routes.

## Changed tests and why (D-27)

- **`request-form.test.tsx`.** The suggestions test becomes six tests of the selects, the recorded values, the empty lists, AA2's field errors and the absent suggestion field; the field-map regex reads Division and Business unit as comboboxes; two tests choose or type elsewhere.
- **`request-actions.test.ts`, `new-request-page.test.tsx`, `request-routes.test.tsx`.** AA2's mapping in the actions; the pages' lists read and its failure.
- **`contract-response-parity.test.ts`.** `request.getRequestFormMetadata` joins the parser inventory.
- **`contract-catalogue.integration.test.ts`.** The 22-29 contract test, the delta comment, the description's pointer, three catalogue image names, Phase 21's item 5 read through `withoutPhase22Catalogue`, and Phase 20's delta check read through the Phase 22 strip (deviation 9).
- **`authorization-matrix.ts`.** The suggestions row becomes `{ ...humanAnalystOnly(200), noToken }`.
- **`request-suggestions.integration.test.ts`.** Jane, Maya, the risk owner and the Admin are 403 with no data.
- **The e2e helpers and specs**, as above.

## Deviations from Plan

1. ⚑ **Files outside the plan's list:** `request-list-choices.ts` (new, the zod-free list logic), `request-actions.ts` and its test (AA2's mapping lives in the actions, which hold the sent values), `new-request-page.test.tsx` and `request-routes.test.tsx` (the pages' new read). `authorization-policy.unit.test.ts` is on the list but needed no change: it does not assert the Requestor's suggestions grant.
2. ⚑ **The fix commit `b9c9d80b3`.** The first Task 1 verify failed its copy greps, which look for the §7.3 strings in `request-form.tsx`; the copy moved there from the domain module.
3. ⚑ **The announcement** is made only when a unit was actually cleared; changing the division with no unit chosen announces nothing.
4. ⚑ **Business unit stays enabled** when a unit is recorded without a division, so the recorded value can be seen and changed.
5. ⚑ **The description is kept** and §7.3's hint is appended after it in the same description.
6. ⚑ **A failed lists read** shows the new and edit pages' error state (the edit page under its unavailable header), rather than empty selects.
7. ⚑ **Copy the UI-SPEC does not give:** `Choose another division.` (`DIVISION_NOT_ON_LIST` when the sent division is empty) and `Choose a division first.` (`BUSINESS_UNIT_NOT_ON_LIST` with no division).
8. ⚑ **A recorded off-list value** is placed first, right after `Not set`.
9. ⚑ **Two Task 2 test adjustments outside the RED commit**, both in the GREEN:
   - `contract-catalogue.integration.test.ts`'s `PHASE20_CONTRACT_DELTA_PRESENT` check failed once the Requestor's grant was withdrawn (Phase 20's delta lists it). It now reads the delta through `withoutPhase22Specification`/`withoutPhase22Catalogue`, which restore the grant from the base image. The closed delta constants are unchanged (the verify's loop confirms).
   - The pre-commit run's `lms-transport-contract.unit` failures were an artefact of an uncommitted tree (it compares with `HEAD`); they passed after the commit.
10. ⚑ **Stale comments** on the suggestions scope in `request-schema.ts`, `request-service.ts` and `request-actions.ts` were updated in the Task 2 GREEN.
11. **E-1's "before"** reused 22-21's verify on identical route source, as above.
12. **F-W20.** The `jane` page the block used is still created and closed by the test (only the block changed, as the plan says); it is now unused.

## Issues

- **Mobile runs.** Only the desktop project ran, as every Phase 22 verify does; the selects' phone height is proven in Vitest by class.
- **The screen-reader backstop** (the clear announcement read once) is unverified, as planned.
