---
phase: 17-mitigation-response-and-residual-reassessment
plan: 18
subsystem: my-risk-assessments-home-and-sidebar
tags: [web, my-risk-assessments, participant-read, home, navigation-counts, quick-find, exports, export-vocabulary, analyst-list, route-budget, tdd]
status: complete

requires:
  - phase: 17-mitigation-response-and-residual-reassessment
    provides: "17-08's MyRiskAssessmentListResponse (stage, parts, ownRiskCount, roundNumber, awaitingYourResponse, roundOpenedAt, yourResponseDraft), its filters[part|stage|awaiting], myRiskAssessmentListResponseSchema and the vocabulary's hidden Stage and Your part; 17-10's With others; 17-15's ParticipationStatusBadge; 17-17's participant page and #your-response"
provides:
  - "assessment-service.ts: MyRiskAssessmentQuery, parseMyRiskAssessmentQuery, listMyRiskAssessments (parity entry listMyRiskAssessments, no narrowing), countMyRiskAssessments, MyRiskAssessmentExportQuery; exportMyRiskAssessments sends the list's three filters"
  - "assessment-schema.ts: MyRiskAssessmentListItem and myRiskAssessmentListItem; assessment-list-chips.ts: myRiskAssessmentFilterChips"
  - "My risk assessments (ReleasedAssessmentList): Stage with Respond to round {n}, Your part, Part/Stage/Response filters and chips, phone cards, first-use and filtered empty states, §14.1's description on the page, loading and error"
  - "The My export: Stage and Your part visible in both vocabulary copies (after Request title), the action's closed Part/Stage/Response values"
  - "The sidebar's My risk assessments count (myRiskAssessmentsAwaitingResponse, needs or need your response)"
  - "Home's Needs your action: awaited responses first, §14.2's description, footer and cleared copy, no first-use state for a participant"
  - "Quick find's My group on the full list; the analyst list's stage line (AssessmentStatusBadge)"
affects: [17-19]

actuals:
  tokens: 16400  # chars/4 over the realised diff 36396c6e^..6465424c (65,630 bytes of added lines, 31 files, +845 -127)
  tasks: 3
  commits: 6  # two RED, two GREEN, Task 3's spec commit, one deviation fix; this summary and the STATE commit follow

tech-stack:
  added: []
  patterns:
    - "One list read for every figure: the list, its export, the sidebar count (a one-row page), Home's awaited items and quick find all read GET /v1/my_risk_assessments through assessment-service.ts"
    - "A closed URL filter is lenient on the page (an unknown value falls back to no filter) and strict at the export action (an unknown value is refused, never dropped)"

key-files:
  created: []
  modified:
    - apps/csrm/app/(app)/app/assessments/page.tsx
    - apps/csrm/app/(app)/app/assessments/loading.tsx
    - apps/csrm/app/(app)/app/assessments/error.tsx
    - apps/csrm/src/features/assessments/released-assessment.tsx
    - apps/csrm/src/features/assessments/assessment-list.tsx
    - apps/csrm/src/features/assessments/assessment-service.ts
    - apps/csrm/src/features/assessments/assessment-schema.ts
    - apps/csrm/src/features/assessments/assessment-list-chips.ts
    - apps/csrm/src/features/exports/export-actions.ts
    - apps/backend/src/csrm/exports/export-vocabulary.json
    - apps/csrm/src/features/exports/export-vocabulary.json
    - apps/csrm/src/features/quick-find/quick-find-actions.ts
    - apps/csrm/src/config/navigation/navigation.ts
    - apps/csrm/src/components/shell/navigation-counts.ts
    - apps/csrm/src/features/home/requestor-home.tsx
    - apps/csrm/src/features/home/requestor-home-presentation.ts
    - apps/csrm/src/features/home/requestor-home-service.ts
    - apps/csrm/e2e/accessibility.spec.ts
    - apps/backend/tests/exports.integration.test.ts

key-decisions:
  - "The sidebar's My risk assessments link keeps href /app/assessments (Phase 11's count pattern, aria-current, no client logic added to the shell); its count equals the total of /app/assessments?awaiting=me, which Home's footer opens"
  - "The Status select leaves My risk assessments: Stage's Released replaces its one option. A status in the address still narrows, chips and exports, so older links keep working"
  - "Home reads how many assessments the viewer takes part in (a one-row page, an enhancement like the status summary) so a participant with no request is never offered the first-use state"
  - "The My export action refuses an unknown Part, Stage or Response value instead of dropping it, so a file never holds rows the list does not show"

requirements-completed: []

duration: 40min
completed: 2026-11-07
---

# Phase 17 Plan 18: My risk assessments, the sidebar count and Home's awaited responses Summary

**My risk assessments lists every assessment a person takes part in, marked with its stage and their part and one step from the awaited response. The sidebar counts the responses awaited, Home lists them first, quick find widens with the list, and the analyst list shows the stage line. All of it runs over 17-08's one list read.**

## Performance

- **Duration:** about 40 minutes (03:17Z to 03:57Z, 2026-11-07)
- **Tasks:** 3 of 3
- **Files:** 31 changed (the plan's 32 less the two specs that needed no change, plus `navigation.test.ts`)

## What exists now

- **The full read (D-28).** `listMyRiskAssessments(query)` reads `GET /v1/my_risk_assessments` with `filters[part]`, `filters[stage]` and `filters[awaiting]`, parsed by 17-08's `myRiskAssessmentListResponseSchema`. Its parity entry `listMyRiskAssessments` → `MyRiskAssessmentListResponse` has no `narrowedPaths` and passes all five modes. No bound was removed from any schema; `assessmentSummarySchema` and `documentIdSchema` are untouched, and the grandfathered entries are not stale. `parseMyRiskAssessmentQuery` is closed the way `parseAssessmentCollectionQuery` is: an unknown value falls back to no filter. `countMyRiskAssessments(filters)` is a one-row page of the same read.
- **My risk assessments (§14.1).** There are six columns:
  - `Assessment`;
  - `Request title`;
  - `Stage`: the stage badge through `ParticipationStatusBadge`, with `Respond to round {n}` linking to `#your-response` while the response is awaited;
  - `Your part`: `Requestor`, `Risk owner · {k} {risk|risks}`, or both;
  - `Overall rating` and `Released`: `Not released` before release.

  The filters are `Part`, `Stage`, `Response` and the existing `Overall rating`, with their chips. The phone card shows the number with the stage, the title, `Your part: …`, the link, and `Released {date}` with the rating once released. There is a first-use empty state and the shared filtered one. §14.1's description is on the page, `loading.tsx` and `error.tsx`. The table keeps its name, `My released risk assessments`.
- **The My export.** `exportMyRiskAssessments` sends the list's three filters. 17-08's interim `filters[stage]=released` is gone. Both vocabulary copies show `Stage` and `Your part`, byte-identical, in the list's order. The Strapi export's default header row is `Assessment, Request title, Stage, Your part, Overall rating, Released`, and its rows are the list's.
- **The sidebar count (§14.2).** `navigation-counts.ts` reads `countMyRiskAssessments({ awaiting: 'me' })` for the Requestor's `My risk assessments`. The link is named `My risk assessments, {n} needs|need your response`. Zero, a refusal or a failure shows nothing. The analyst navigation has no such item and makes no such read.
- **Home's Needs your action (§14.2; UI-D13).** Awaited responses come first, read through `listMyRiskAssessments` with `awaiting: 'me'`. Each has three lines:
  1. `{number} · {request title}`, linking to `#your-response`;
  2. `Round {n} · Released for response {date}` from `roundOpenedAt` as a `LocalInstant` date, ending ` · Draft saved` when `yourResponseDraft` is true;
  3. `Respond to round {n}.`

  The requests and questionnaires follow, up to ten in all. The footer adds `View all {a} in My risk assessments`, which opens `/app/assessments?awaiting=me`. The truncation note counts both lists. The description and cleared copy are §14.2's. A person who takes part in an assessment but has no request sees `No work waiting for you`, never `No requests yet`. Released assessments still reads the released-only `listMyReleasedAssessments`.
- **Quick find (D-28; Phase 11 D-49).** The `my-assessments` group reads `listMyRiskAssessments` with the term query it built before, and links `/app/assessments/{id}` as before.
- **The analyst list (§14.3).** `AssessmentList` shows the stage badge under the status, in the cell and on the card, for `released-for-response` and `with-security-analyst` only.

## Task Commits

1. **Task 1 (tracer): the list with its full read and export columns.** RED `36396c6e`, GREEN `5be58f38`.
2. **Task 2: the count, Home, quick find and the analyst stage line.** RED `b9048ce1`, GREEN `409355fb`.
3. **Task 3: the specs.** `36d74feb`.
4. **Deviation fix (Rule 1):** `6465424c`.

## Verification

| Check | Result |
| --- | --- |
| Task 1 RED (web) | 25 failed, 311 passed. The four new action refusal cases passed already, because an unknown key was refused before. |
| Task 1 RED (Strapi `exports.integration`) | 49 tests: 47 passed, 2 failed (the My export pins), 17.7 s |
| Task 1 verify | **exit 0**. Vitest: 28 files, 1,222 passed (19.9 s). `cmp` identical; `MY_EXPORT_COLUMNS_VISIBLE`. Typecheck, style check and lint clean. Strapi exports, vocabulary and export-view files: 61 tests, 61 passed, 0 failed (18.4 s). |
| Task 1 tracer gate | The verify passed end to end, so expansion continued. |
| Task 2 RED | 18 failed, 1,122 passed |
| Task 2 verify | **exit 0**. Vitest: 38 files, 1,142 passed (20.3 s). Typecheck, style check and lint clean. |
| Task 3 verify, run 1 | **exit 1** on the clean-tree check only (the spec edit was not yet committed). Playwright: 64 passed (5.2 min). |
| Task 3 verify, run 2 (committed tree) | **exit 0**. Playwright: 64 passed, 0 failed, 0 flaky (5.2 min). |
| Full web Vitest | First run: 1 failure (the phone-card guard), fixed in `6465424c`. Then 264 files, 7,208 passed (32.9 s). |
| Plan-level verify at HEAD (`6465424c`) | **exit 0**. Playwright `accessibility`, `production-hardening`, `navigation-and-home` (desktop and mobile) and `performance` (desktop): 64 passed (53 desktop, 11 mobile), 0 failed, 0 flaky (5.3 min). The route check passed and the tree was clean. |

### Route bytes (desktop, measured since T0, at HEAD)

| Route | Bytes | Limit | 17-17 | Plan baseline |
| --- | --- | --- | --- | --- |
| `/app/risks/{documentId}` | 265,567 | 295,000 | 265,545 | 264,813 |
| `/app/requests/{documentId}` | 291,649 | 295,000 | 291,619 | 291,977 |
| `/app` | 232,561 | 300,000 | 232,539 | 232,629 |
| `/app/review/assessments/{documentId}` | 431,524 | 460,000 | 428,318 | 411,140 |

- **The shell.** It grew by about 30 bytes: one count key and one meaning. All four routes are within decision 9's limits, and `/app/requests/{documentId}` keeps 3,351 bytes of headroom.
- **The editor.** It grew 3,206 bytes, to 28,476 under its override. It loads none of the changed modules directly. The likely cause is the analyst's Risk assessments list chunk, which the editor prefetches and which now carries the stage badge. This is not isolated further.

## Spec assertions changed

- `accessibility.spec.ts` changed its three surface labels, `analyst`, `Requestor` and `Secondary Requestor My Risk Assessments`, to `… My risk assessments` (lines 462, 499, 530).
- `production-hardening.spec.ts` and `navigation-and-home.spec.ts` needed no change. Both projects' runs showed no assertion of the old list description, the old Home copy or Needs your action's first item.
- `git grep "My Risk Assessments"` over `apps/csrm/e2e` and `apps/csrm/src`, excluding `approved-copy` and `assessment-release-workflow.spec.ts`, prints nothing.

## Deviations from Plan

1. **[Rule 3] `navigation.test.ts` count pins.** The file is outside the plan's list. Its Phase 11 pin of the Requestor's counted items, and its meaning table, now include `myRiskAssessmentsAwaitingResponse`. Commit `409355fb`.
2. **[Rule 1] Phone-card guard (`6465424c`).** `data-table.test.tsx`'s phone card rows check reads each list's number-and-badge row inline in `renderMobileCard`. Two of my changes hid rows from it:
   - the My card was extracted into its own component;
   - the analyst status wrapper was named `AssessmentStatus`.

   I put the card back inline and renamed the wrapper `AssessmentStatusBadge`. The guard is unchanged.
3. **Vocabulary order.** The vocabulary writes visible columns first, in on-screen order. So both copies also move `stage` and `yourPart` from the end to after `requestTitle`, which gives the plan's header row. The copies stay byte-identical.
4. **Route test mock (Task 1 GREEN).** My RED rename removed `parseAssessmentCollectionQuery` from `released-assessment-route.test.ts`'s service mock, and the analyst route still imports it. I restored it beside `parseMyRiskAssessmentQuery`.
5. **Line drift.**
   - `myRiskAssessmentListResponseSchema` and `MyRiskAssessmentSummary` live in `assessment-server-schema.ts`, not `assessment-schema.ts`.
   - `listMyReleasedAssessments` is at `assessment-service.ts:608` (cited :596).
   - `exportMyRiskAssessments` is at :685 (cited :669).
   - `parseAssessmentCollectionQuery` is at :265 (cited :262).
   - `AssessmentList` is at :652 (cited :651).

   No client-only bound was removed from `myRiskAssessmentListResponseSchema`; it needed none.
6. **Tooling: generated types.** Each of the three Playwright boots rewrote `apps/backend/types/generated/contentTypes.d.ts` with +198 −0, Phase 17's own types only. Each time I restored it with `git checkout --` and never staged it.

## Executor decisions (pending the pilot's confirmation)

1. **The sidebar link's href.** It stays `/app/assessments`. The plan's "Count" bullet and §14.2 say the count opens `/app/assessments?awaiting=me`. But Phase 11's counts link their own list: `UX07_COUNT_EQUALS_LIST` proves My requests' count against `/app/requests?holder=requestor` while the link opens `/app/requests`. Also:
   - `activeNavigationHref` marks the current item by href;
   - switching the href once the streamed count settles would add client logic to the shell, which every key route loads.

   The figure still equals that list's total (X-10), and Home's footer opens `?awaiting=me` directly.
2. **No Status select.** §14.1 names Part, Stage and Response, and keeps Overall rating. The old select's one option, `Released`, is Stage's `Released`. A `status` in an older link still narrows the list, shows its chip and goes to the export.
3. **The Response chip reads `Response: Awaiting your response`.** The shared DataTable chip always reads `{filter}: {value}`, as `Notes: New notes` does. §14.1 writes the chip as `Awaiting your response`.
4. **Home's participation read.** `countMyRiskAssessments({})` is caught on its own, like the status summary. If it fails, Home shows the cleared state, not first use.
5. **Needs your action is one section over two reads**, as With others is: it fails when either read does. The page error still needs all three sections to fail.
6. **Home's footer order:** `View all {r} in My requests`, then `View all {a} in My risk assessments`. The awaited items are in the list's default order (`generatedDate:desc`).
7. **The My export action refuses an unknown Part, Stage or Response value** with the 400 copy (`urlQuerySchema`'s `closedKeys`), where the page drops one.
8. **Quick find's My group keeps its secondary line**, the assessment status (`In review` before release), as the plan says ("no work of its own").
9. **The analyst card stacks the stage badge under the status** at the card's right.
10. **Verify order.** Task 3's verify ends with the clean-tree check, so I committed the spec edit and then ran it (batch A's precedent).

### Derived copy, for approval

- Status names that are not in §14.1 or §15:
  - the list's loading status, `Loading risk assessments` (was `Loading released risk assessments`);
  - the permission heading, `You don’t have access to risk assessments`.
- The selects' accessible names: `Filter by part`, `Filter by stage` and `Filter by response`, in the list's existing `Filter by …` form.
- The Response chip, `Response: Awaiting your response` (decision 3).
- A Home awaited item whose request has no title reads its number alone.

## Findings for the pilot

- **The `status` parameter text (brief item 2a).** On `GET /v1/my_risk_assessments` and its export, the text still says the collection holds only the Requestor's completely released assessments. The page now lists every participation, and `status` narrows all of them. The web sends `status` only from an older link. The specification is not edited here; the text is for the post-execution pass.
- **Overall rating before release.** The list reads `Not released` there, as §14.1 says. The export writes the served rating, which is empty for the fixtures' unreleased rows. Both tests pass. If the server ever serves a rating before release, the two would read differently.

## For the pilot to pass to lms

- `globals.css`: unchanged.
- `served-operations.json`: unchanged. No operation was added, and every new caller is `assessment-service.ts`, already the My list's caller. lms's two count pins are untouched.
- No lms-fixed input was changed. The manifest's `navigation.ts` is `e2e/helpers/navigation.ts`, not the config file.

## Open items from the brief

- **Assignment-offer gap:** untouched. No file of this plan names that code.
- **Assessment-level AI values:** no AI path was added or changed.
- **Two contract texts:** untouched; see the finding above for 2a.

## Threat Flags

None. T-17-52 (D-24): every new surface reads Strapi's participant-scoped list. The page, Home, the count, quick find and the export add no read of their own, and the unit tests prove the reads.

## Known Stubs

None.

## Self-Check: PASSED

Every file listed exists. Commits `36396c6e`, `5be58f38`, `b9048ce1`, `409355fb`, `36d74feb` and `6465424c` are in the log.
