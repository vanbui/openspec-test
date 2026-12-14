---
phase: 22-admin-role-and-configurable-lists
plan: 22
subsystem: web
status: complete
tags: [nextjs, risk-types, retirement, reference-data, owner-page, decision-review, playwright]

requires:
  - phase: 22-09
    provides: "POST /v1/risk_types/{riskTypeId}/retire and /reinstate, the list's status filter and meta.statusCounts, the active-only picker, 409 RISK_TYPE_RETIRED, the owner read's category, riskType and mitigationControls, the decision reviews' earlierReviews and earlierReviewCount"
  - phase: 22-21
    provides: "the list editor's optimistic retire and Undo pattern, StatusBadge's referenceEntry retired"
  - phase: 22-18
    provides: "the reference lists' read and manage split"
provides:
  - "The Admin retires and reinstates Risk Types from the list (Show Active/Retired, ?show=retired) and from the detail header"
  - "list-options.ts (zod-free): retiredLabel, riskTypeChoiceLabel, heldRiskTypeChoice"
  - "§12 AA3 in refusal-copy.ts: REFERENCE_WRITE_FORBIDDEN, riskTypeRetiredMessage, referenceRefusal; RISK_TYPE_RETIRED in assessmentEditRefusalMessage"
  - "retireRiskType, reinstateRiskType, listHeldRiskTypes and listRiskTypes(query, status) in administration-service.ts; retireRiskTypeAction, reinstateRiskTypeAction"
  - "A held retired Risk Type reads `{name} (retired)` in the Risk form, the risk table and its picker, and the register's Risk detail editor, and is never offered"
  - "The owner page's Category, Risk Type and Mitigation controls (follow-up item 6)"
  - "Earlier reviews ({k}) on both decision reviews (follow-up item 7)"
affects: [22-30, 22-23, 22-24, 22-25]

actuals:
  tasks: 3
  commits: 8

tech-stack:
  added: []
  patterns:
    - "A held reference value the active picker read lacks is named through the Administration detail on the server, then read `{name} (retired)` and kept selected"

key-files:
  created:
    - apps/csrm/src/features/lists/list-options.ts
    - apps/csrm/src/features/lists/list-options.test.ts
  modified:
    - apps/csrm/src/features/administration/administration-workspace.tsx
    - apps/csrm/src/features/administration/administration-service.ts
    - apps/csrm/src/features/administration/administration-actions.ts
    - apps/csrm/src/features/administration/administration-form.tsx
    - apps/csrm/src/features/administration/administration-workflow.test.tsx
    - apps/csrm/src/features/administration/administration-service.test.ts
    - apps/csrm/app/(app)/app/admin/[collection]/page.tsx
    - apps/csrm/app/(app)/app/admin/[collection]/[documentId]/page.tsx
    - apps/csrm/src/features/assessments/risk-editor.tsx
    - apps/csrm/src/features/assessments/risk-editor.test.tsx
    - apps/csrm/src/features/assessments/assessment-actions.ts
    - apps/csrm/src/features/risk-table/risk-table.tsx
    - apps/csrm/src/features/risk-table/risk-detail-sheet.tsx
    - apps/csrm/src/features/risk-table/assessment-record.ts
    - apps/csrm/src/features/risk-table/cell-editors/basic-cell-editors.tsx
    - apps/csrm/src/features/risk-table/cell-editors/picker-cell-editors.tsx
    - apps/csrm/src/features/risk-table/cell-editors.test.tsx
    - apps/csrm/app/(app)/app/review/assessments/[documentId]/(record)/page.tsx
    - apps/csrm/app/(app)/app/review/assessments/[documentId]/(record)/risks/page.tsx
    - apps/csrm/src/features/risks/risk-detail-editor.tsx
    - apps/csrm/src/lib/api/refusal-copy.ts
    - apps/csrm/src/lib/api/refusal-copy.test.ts
    - apps/csrm/src/features/contract-response-parity.test.ts
    - docs/references/served-operations.json
    - apps/csrm/src/features/treatment/owner-risk-view.tsx
    - apps/csrm/src/features/treatment/owner-risk-view.test.tsx
    - apps/csrm/src/features/treatment/decision-review.tsx
    - apps/csrm/src/features/treatment/decision-review.test.tsx
    - apps/csrm/src/features/treatment/treatment-domain.ts
    - apps/csrm/src/features/risks/post-release/post-release-panel.test.tsx

key-decisions:
  - "The picker read serves active types only, so a stored type it lacks is retired; its name comes from the Administration detail, read on the server only when such a type is held"
  - "A failed held-type read is the route's error state, so a held type never reads as unset"
  - "The retire and reinstate parsers are the detail read's, registered against RiskTypesAdministrationResponse"

requirements-completed: []

completed: 2026-12-12
---

# Phase 22 Plan 22: Risk Type retirement in the app, and the owner page's follow-up items 6 and 7 Summary

**The Admin retires and reinstates Risk Types in the app, a retired type reads `(retired)` wherever a risk holds it and is never offered, and both risk pages now show the risk's category, Risk Type, controls and earlier decision reviews from the server (D-18, ruling 12; 22-UI-SPEC §4.1, §4.2, §12 AA3, pilot amendments 2 and 3).**

- **The list (§4.2).**
  - Risk Types gain `Show` with `Active ({n})` and `Retired ({n})` from the served `meta.statusCounts`, for the Admin and analysts alike. The choice is kept in the address as `?show=retired` and survives search, sort and paging.
  - The Admin's rows end with a ghost small pill `Retire` (named `Retire {name}`). Retired rows carry the shared `Retired` badge and an outline small `Reinstate` with `ArchiveRestore`. Phones carry the same act on each card. Readers get no act.
  - Each act applies at once: the row leaves the view, the counts and total move, and focus goes to the next row's act (else the previous one, else the search).
  - The toasts are §4.2's: `Retired “{name}”. It’s no longer offered for new risks.` with Undo, then `Reinstated “{name}”.`; and `Reinstated “{name}”. It’s offered for new risks again.` with Undo, then `Retired “{name}”.`.
  - A 403 rolls back with AA3's `Reference data is maintained by the Admin. You can read and export it.`. Any other failure rolls back with 22-21's `We couldn’t retire “{name}”. It’s back where it was.` and Try again.
  - Export stays unfiltered, because the export operation takes no status.
- **The detail (§4.1).** The Admin gets `Retire Risk Type` or `Reinstate Risk Type` (outline) beside `Edit Risk Type`, with the same toasts, then the page refreshes. A reader sees only the `Retired` badge on a retired type.
- **Where a type is held (X-77).**
  - The Risk form keeps a held retired type selected as `{name} (retired)`, right after `Not specified`, and offers only active types otherwise.
  - The risk table's cell reads `{name} (retired)`. Its picker shows the held type as the selected value with Clear, which empties the cell. Search finds only active types.
  - The register's Risk detail editor (`/app/risks/{id}`) does the same from the served `riskType`.
  - The review Overview and Risks routes read each held type that the active list lacks through `GET /v1/risk_types/{id}` (`listHeldRiskTypes`). No read is made when none is held. A 404 is skipped; any other failure is the route's error state.
- **AA3.** A 409 `RISK_TYPE_RETIRED` on a Risk save puts `“{name}” is retired. Choose an active Risk Type.` on the Risk type field and the form alert, and the choice is kept. The 403 for any reference write now reads AA3's sentence, replacing `You do not have permission to manage {plural}.`.
- **Owner page, item 6.**
  - `Category` and `Risk Type` sit after `Impact` and before `Impacted system`. A retired type reads `{name} (retired)` with no badge.
  - After `Executive approver` comes the h3 `Mitigation controls`, with one definition list per control: `Control`, `Control owner`, `Status`, `Implementation due` and `Implemented`. The lists stack below 640px.
  - An absent value reads `Not recorded`, and so does the list when there is no control. No effectiveness, evidence or review date renders.
- **Earlier reviews, item 7.**
  - `DecisionReview` draws an outline small toggle, `Earlier reviews ({k})`, with `aria-expanded` and `aria-controls`. It is closed by default and absent at 0.
  - Expanded, it lists the served reviews newest first. Each shows `Confirmed`, `Renewed` or `Not confirmed` (body, 500), then `{name} · {part} · {date}` (caption, secondary), then the rationale (`whitespace-pre-wrap`). A missing name reads `Name not available`.
  - The last confirmation stays on the status line. The owner page and the post-release panel both render the toggle from their own read.

## Task Commits

1. Task 1:
   - `a9e131060` test(22-22): pin Risk Type retirement in the app
   - `a1522e013` feat(22-22): let the Admin retire Risk Types and mark retired types where held
2. Task 2:
   - `e2c71909c` test(22-22): pin the owner page's category, Risk Type and controls
   - `cdd6af0fd` feat(22-22): show the risk's category, Risk Type and controls on the owner page
3. Task 3:
   - `0041c7a60` test(22-22): pin the decision reviews' earlier reviews
   - `17967c66f` feat(22-22): list a risk's earlier decision reviews on both pages
   - `1bf4e52a0` fix(22-22): keep the earlier reviews' outcome words in the decision review module

| RED commit | Failed |
| --- | --- |
| Task 1 | 18 of 1,014 (7 files; list-options failed to load) |
| Task 2 | 2 of 17 |
| Task 3 | 4 of 51 |

## Verification

| Run | Result | Counts |
| --- | --- | --- |
| `served-operations:write` (before `a1522e013`) | EXIT=0 | retire and reinstate gain `webCallers: administration-service.ts`; `lms` unchanged |
| Task 1 verify (`a1522e013`) | EXIT=0 | Vitest 2,209/2,209 (52 files); served-operations integration passed; Playwright performance 35/35; 28 ROUTE_BYTES within limits |
| Task 2 verify (`cdd6af0fd`) | EXIT=0 | Vitest 511/511 (14 files) |
| Full web suite (before `17967c66f`) | EXIT=0 | 377 files, 10,934 tests, 0 failed |
| Form 17 (`lms-fixed-inputs`, `e2e-helpers` from `PHASE_22_GATE`'s copy at `7a0689169`) | EXIT=0 | |
| Task 3 verify (`17967c66f`) | EXIT=1 | Vitest 860/860, full suite 10,934/10,934, typecheck, style, lint passed; the copy greps failed (`Renewed`, `Not confirmed` lived in `treatment-domain.ts`). Fixed in `1bf4e52a0` (form 17 rerun first: EXIT=0) |
| Task 3 verify rerun (`1bf4e52a0`) | EXIT=0 | Vitest 860/860 (28 files); full web suite 377 files, 10,934 tests; `cmp` of the approved copy; form 17; Playwright performance 35/35; 28 ROUTE_BYTES within limits |

No Strapi source, content type, LMS-owned file, gate or approved copy changed. `PHASE_22_GATE` did not move.

## Route bytes (E-1, form 14)

The "before" figures are 22-29 Task 3's verify at `668eb6a0e`, whose route sources are identical to this plan's start (`d82141ce0`; only docs commits between). A RED commit cannot build, because `next build` type-checks test files.

| Route, actor | Before (`668eb6a0e`) | After Task 1 (`a1522e013`) | Task 3 verify rerun (`1bf4e52a0`) |
| --- | --- | --- | --- |
| `/app`, Requestor (and Security Analyst, Admin) | 240,817 | 241,875 (+1058) | 241,870 |
| `/app/requests`, Requestor | 281,615 | 282,673 (+1058) | 282,668 |
| `/app/requests/{documentId}`, Requestor | 284,492 | 285,807 (+1315) | 285,804 |
| `/app/review/assessments/{documentId}`, Security Analyst | 414,720 | 416,926 (+2206) | 416,928 |
| `/app/review/assessments/{documentId}/risks`, Security Analyst | 301,133 | 302,315 (+1182) | 302,314 |
| `/app/risks`, Security Analyst | 286,774 | 287,875 (+1101) | 287,870 |
| `/app/risks/{documentId}`, Security Analyst | 275,414 | 276,432 (+1018) | 276,428 |
| `/app/assessments/{documentId}`, Requestor | 285,768 | 286,943 (+1175) | 286,937 |
| `/app/my-risks`, Secondary Requestor | 279,703 | 280,761 (+1058) | 280,756 |
| `/app/my-risks/{documentId}`, Secondary Requestor | 287,485 | 288,413 (+928) | 288,681 |
| `/app/admin/divisions`, Admin | 254,097 | 255,623 (+1526) | 255,622 |
| `/app/admin/controls`, Security Analyst | 266,698 | 284,713 (+18015) | 284,709 |

- **Within limits.** All 28 routes are within their limits, with no `HEADROOM_FAIL` or `FLOOR_STOP`. No budget or override changed.
- **Every route grew by about 1,058 bytes** from the shared first load. This is most likely `refusal-copy.ts`, which grew with AA3 and is in the shared chunk; it was not traced chunk by chunk.
- **`/app/admin/controls`** (Security Analyst, not a key route) grew 266,698 → 284,713. The shared Administration workspace now carries the Show control, the toasts and the status badge.

## Changed tests and why (D-27)

- **`administration-workflow.test.tsx`.** It adds Show, Retire, Undo, rollback, the reader's view, the other lists and the detail action, and mocks the two new actions over the real module. The new list tests press the table's buttons, because the phone cards carry the same acts (fixed in the GREEN).
- **`administration-service.test.ts`.** It covers the two POSTs, their revalidation, the refusal shape, and the status query.
- **`refusal-copy.test.ts`.** It adds AA3. `RISK_TYPE_RETIRED` joins the save reasons table that `assessmentEditRefusalMessage` reads (GREEN).
- **`contract-response-parity.test.ts`.** It registers the retire and reinstate parsers. The grandfather backlog count rises from 39 to 41 (they share the detail parser's bound).
  - ⚑ The RED test parsed the boundary instances without the detail's narrowings, so the GREEN asserts the operations' response `$ref`, the shared parser and the shared narrowings instead.
- **`risk-editor.test.tsx`, `cell-editors.test.tsx`, `list-options.test.ts`.** These cover the held retired type and AA3 at the field.
- **`owner-risk-view.test.tsx`.** It covers item 6 and the owner page's toggle. The helpers' parameter type was fixed in the GREEN for strict TypeScript.
- **`decision-review.test.tsx`, `post-release-panel.test.tsx`.** These cover item 7. The panel test's date reads `2 June 2026`, which is en-AU's short month for June (fixed in the GREEN).

## Deviations from Plan

1. ⚑ **Files outside the plan's list:**
   - the two admin pages (they read `show` and pass the counts; the detail page passes the status action);
   - `administration-form.tsx` (a `statusAction` slot beside Edit);
   - `administration-service.test.ts`;
   - `assessment-actions.ts` (it now returns the `RISK_TYPE_RETIRED` reason);
   - `assessment-record.ts`, `risk-table.tsx`, `risk-detail-sheet.tsx`, `basic-cell-editors.tsx` and the two review pages (the held types' names);
   - `risk-detail-editor.tsx` (the register editor would otherwise clear a held retired type on save);
   - `treatment-domain.ts` (the earlier review type).
2. ⚑ **Held types are read per page.** The picker serves active types only and the analyst read serves only an id, so the review routes make one Administration detail read per held retired type.
3. ⚑ **Copy the UI-SPEC does not give:**
   - `Choose an active Risk Type.` (AA3 with no name, and the save's form error before the editor names the type);
   - the rollback for any failure other than a 403, which reuses 22-21's `We couldn’t {retire|reinstate} “{name}”. It’s back where it was.` with `Try again`;
   - `Name not available` for a held type that no read names, in the table picker.
4. ⚑ **AA3's 403 sentence replaces the old wording** for every reference write refused with 403 (create and update included), not only retire and reinstate.
5. ⚑ **A held retired type** is placed first, right after `Not specified`.
6. ⚑ **The fix commit `1bf4e52a0`.** The first Task 3 verify failed its copy greps, which look for the outcome words in `decision-review.tsx`; the function moved there from `treatment-domain.ts`.
7. **The parity entries** use `component: 'RiskTypesAdministrationResponse'`, like the detail read, rather than the operation path. The inventory's types need a component, and both operations answer that component.

## Issues

- **Bulk table saves.** A bulk save refused with `RISK_TYPE_RETIRED` reads the table's generic refusal, because the transport does not keep `details.riskTypeId`. The single Risk form names the type.
- **The AI proposal's Risk Type value** on the Overview reads the active list only, so a held retired type shows as unset there.
- **Mobile.** Only the desktop project ran; the phone layout of the controls lists is proven by class only.
