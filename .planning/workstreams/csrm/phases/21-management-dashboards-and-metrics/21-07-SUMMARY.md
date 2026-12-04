---
phase: 21-management-dashboards-and-metrics
plan: 07
subsystem: queue-ageing-and-requestor-time
status: complete
tags: [review-queue, stage-filter, age-band, in-stage, queue-export, export-vocabulary, family-z, column-choice, my-requests, requestor-home, wa-11, bx-13, contract-delta, playwright-full-run, tdd]
requires:
  - "21-06: joinLatestStage(connection, query, requestIdColumn, alias = \"ls\"), whereCurrentStage, whereAgeBand(query, band, today), projectInStage, RequestInStage; createCycleTimesRepository(strapi).queueAgeing (the equal-totals oracle); tests/helpers/insight-fixtures.ts (injectedToday, mountedModule, writeInsightStageRows, numericIdOf); 21-06 executor decision 1 (an open request with no stage row matches no stage filter)"
  - "21-03: AssessmentRequestQueryError's optional reason (default LIST_FILTER_INVALID), passed by the request controller's find through denyBadRequest(ctx, message, reason?); PHASE21_CONTRACT_DELTA, phase21BeforeImages, withoutPhase21Specification, withoutPhase21Catalogue"
  - "21-05: phase21-contract-before.json's first entry (send back's description) and PHASE21_BEFORE_IMAGES_NOT_THIS_PLANS"
  - "21-04: metrics-format.ts (requestStages, openRequestStages, ageBands, formatWorkingDays, formatCalendarDays, ageBandLabel); metrics-status-presentation.ts (requestStageLabel)"
  - "21-02: OPEN_REQUEST_STAGES, REQUEST_STAGES (stage-derivation.ts), AGEING_BANDS (insight-constants.ts)"
provides:
  - "collection-scope.ts: the queue's closed stage and ageBand filters (REVIEW_FILTER_KEYS), the inStage sort field (REVIEW_QUEUE_SORT_FIELDS), AnalystReviewRead.stage/ageBand, the queue item's inStage (projectAnalystReviewRequest)"
  - "review-queue-repository.ts: createReviewQueueRepository(strapi, { now? }); count(criteria, activeIds, today?), selectPage(read, activeIds, today?), hydrate(documentIds, today?) with each document's inStage; ReviewQueueCriteria.stage/ageBand; ReviewQueueRepositoryOptions"
  - "export-views.ts: the queue export's Stage and Time in stage chips, the In stage sort label, its count and ids at the pipeline's today"
  - "export vocabulary (both copies): the requestStage and ageBand families"
  - "specification: RequestStage, RequestInStage; the queue's and its export's filters[stage], filters[ageBand] and inStage sort description; AssessmentRequestQueueItem.inStage; MyRequestItem.inStage"
  - "phase21-contract-before.json: four images after send back's (the queue's and export's parameters, AssessmentRequestQueueItem, MyRequestItem); BX-13 reads through both 21 strips"
  - "web: requestInStageSchema and the queue item's inStage (assessment-schema.ts); the queue query's stage, ageBand and inStage sorts (assessment-service.ts); the In stage column, Stage and Time in stage filters and chips, phone line and filtered error (assessment-list.tsx, ListRefusal); lib/api/report-refusal-copy.ts (listFilterRefusal, LIST_FILTER_NOT_RECOGNISED); resolveColumnChoice's rule for a column a stored choice predates; the Export's two closed keys and chips"
  - "my-requests.ts: owner-bound latest stage read in hydrate; projectMyRequest's inStage"
  - "web: MyRequestItem.inStage (request-schema.ts, request-domain.ts: MyRequestInStage); withSecurityAnalystFor and the With others line; inStageCaption on My requests; WA-11's footer total"
affects: ["21-08", "21-09", "21-10", "21-11", "21-12", "21-13", "21-14", "21-15", "21-16", "21-18"]
tech-stack:
  added: []
  patterns:
    - "A figure's list reads the figure's own predicates: the queue's stage and band filters are 21-06's whereCurrentStage and whereAgeBand over joinLatestStage, so each ageing cell opens a list of exactly its count"
    - "The latest stage row is read once per page in the hydration and projected there (projectInStage), so collection-scope.ts takes no runtime import from the stage history (no module cycle)"
    - "A refused filter value is the list's filtered error (family Z, report-refusal-copy.ts), carried from the page as the transport's status and reason"
key-files:
  created:
    - apps/backend/tests/review-queue-ageing.integration.test.ts
    - apps/csrm/src/lib/api/report-refusal-copy.ts
    - apps/csrm/src/lib/api/report-refusal-copy.test.ts
  modified:
    - apps/backend/src/api/csrm-assessment-request/services/collection-scope.ts
    - apps/backend/src/api/csrm-assessment-request/services/review-queue-repository.ts
    - apps/backend/src/api/csrm-assessment-request/services/my-requests.ts
    - apps/backend/src/csrm/exports/export-views.ts
    - apps/backend/src/csrm/exports/export-vocabulary.json
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/fixtures/phase21-contract-before.json
    - apps/backend/tests/review-queue.unit.test.ts
    - apps/backend/tests/review-queue-buckets.integration.test.ts
    - apps/backend/tests/exports.integration.test.ts
    - apps/backend/tests/export-vocabulary.unit.test.ts
    - apps/backend/tests/my-requests.integration.test.ts
    - apps/csrm/src/features/exports/export-vocabulary.json
    - apps/csrm/src/features/exports/export-vocabulary.test.ts
    - apps/csrm/src/features/exports/export-actions.ts
    - apps/csrm/src/features/exports/export-actions.test.ts
    - apps/csrm/src/features/exports/list-export-placement.test.tsx
    - apps/csrm/src/features/assessments/assessment-schema.ts
    - apps/csrm/src/features/assessments/assessment-service.ts
    - apps/csrm/src/features/assessments/assessment-service.test.ts
    - apps/csrm/src/features/assessments/assessment-list.tsx
    - apps/csrm/src/features/assessments/assessment-list.test.tsx
    - apps/csrm/src/features/assessments/assessment-list-chips.ts
    - apps/csrm/src/features/assessments/assessment-list-skeleton.tsx
    - apps/csrm/src/features/assessments/assessment-review-workflow.test.tsx
    - apps/csrm/src/features/assessments/assessment-status-filters.test.tsx
    - apps/csrm/src/components/csrm/column-choice-storage.ts
    - apps/csrm/src/lib/performance/interface-copy-guard.test.ts
    - apps/csrm/app/(app)/app/review/requests/page.tsx
    - apps/csrm/app/(app)/app/review/assigned/page.tsx
    - apps/csrm/src/features/requests/request-schema.ts
    - apps/csrm/src/features/requests/request-domain.ts
    - apps/csrm/src/features/requests/request-table.tsx
    - apps/csrm/src/features/requests/request-table.test.tsx
    - apps/csrm/src/features/requests/request-service.test.ts
    - apps/csrm/src/features/home/requestor-home-presentation.ts
    - apps/csrm/src/features/home/requestor-home.tsx
    - apps/csrm/src/features/home/requestor-home.test.tsx
    - apps/csrm/e2e/navigation-and-home.spec.ts
    - apps/csrm/e2e/review-lists.spec.ts
decisions:
  - "21-07: the service identity keeps exactly the queue read it held before this plan (the analyst agent's read, 200), the new filters included; only Maya is refused (403). The plan's 'Maya and the service identity are refused the queue as today (403)' does not match today's matrix (executor decision 1, confirmed by the pilot in P21-E3)."
  - "21-07: Maya's read of Jane's request is 403, the matrix's refusal of another Requestor's request (authorization.integration's T08A2 convention); the web shows the not-found page as 21-UI-SPEC Z2 says. The plan's '404' is the web's page, not Strapi's status (executor decision 2, confirmed by the pilot in P21-E3)."
  - "21-07: the queue joins the latest stage row only when a stage or age band filter or the inStage order reads it; the counts and pages are the same as with the join always made (executor decision 3, confirmed by the pilot in P21-E3)."
  - "21-07: each row's inStage is projected in the queue's hydration (review-queue-repository.ts) and carried by projectAnalystReviewRequest after a shape check, so collection-scope.ts imports the stage history's lists only, never its read module (a runtime cycle would leave REVIEWABLE_REQUEST_STATUSES unread at load) (executor decision 4, confirmed by the pilot in P21-E3)."
  - "21-07: count, selectPage and hydrate take an optional today, which the queue export passes from the pipeline's one today (G-16); the list reads the repository's clock once per call (executor decision 5, confirmed by the pilot in P21-E3)."
  - "21-07: In stage sorts longest first when chosen (the DataTable's toggle starts ascending, so the queue maps a first choice to inStage:desc), then alternates (executor decision 6, confirmed by the pilot in P21-E3)."
  - "21-07: the filtered error is ErrorState's `We couldn’t load assessment requests` with Z1's sentence as its description and `Clear filters` as its link to the cleared queue; any other failure keeps `Try again`; the two queue pages pass the refusal's status and reason (executor decision 7, confirmed by the pilot in P21-E3)."
  - "21-07: a column a stored choice predates keeps resolveColumnChoice's existing order rule (appended after the stored columns), so In stage shows last for such a viewer until they reorder or reset; its visibility follows its default (executor decision 8, confirmed by the pilot in P21-E3)."
  - "21-07: My requests' caption shows for every item with a stage history (not only the Security Analyst's), its date the entry's UTC calendar date, as the server counts the days (executor decision 9, confirmed by the pilot in P21-E3)."
  - "21-07: WA-11's `risks` is the needs-you list's served total whenever the treatments read is present, decisions included, so the note's total equals the `View all {t}` link (executor decision 10, confirmed by the pilot in P21-E3)."
  - "21-07: BX-13 reads through both 21 strips and phase20-contract-after.json is never regenerated, superseding 20-REVIEW-DISPOSITION's regeneration note (executor decision 11)."
  - "P21-E3 (pilot, 2026-12-03): the With others line on an assigned item is the approved §9 change; request-pick-up.spec.ts's REQ08_REQUESTOR_SEES_ASSIGNEE line-2 assertion changed (a472f766) and the frozen gate's pinned-specs group amended once (f601a3a5, PHASE_21_GATE); executor decisions 1 to 11 confirmed."
metrics:
  duration: 410min
  completed: 2026-12-03
  tasks: 3
  files: 45
estimate:
  tokens: 190000
  tasks: 3
actuals:
  tokens: 32600
  tasks: 3
  commits: 10
---


# Phase 21 Plan 07: Queue Ageing Opens Equal Lists, and the Requestor Sees Their Time With the Security Analyst Summary

The review queue now filters by the request's current recorded stage (`stage`, the six open stages) and the working days in it (`ageBand`, five bands), sorts by `inStage` (longest first, unrecorded last either way) and carries each row's `inStage`, all over 21-06's one latest-row join and band predicate, so for every stage and band the queue's total equals 21-06's queue ageing cell, for the team and for Bob's `assignee=me`; every malformed value is 400 `LIST_FILTER_INVALID`. The queue's export reads exactly as its list and names `Stage` and `Time in stage` on its About sheet through two new vocabulary families. The web queue shows the `In stage` column after `Age`, the `Stage` and `Time in stage` filters with their chips, the phone line and, for a refused filter value, family Z's filtered error from its own module. My requests carries the same `inStage` through its owner-scoped read; the Requestor Home's With others line reads `With the Security Analyst for {n} days` (or `since today`), My requests adds `For {n} days, since {date}`, and Needs your action's footer counts the needs-you list's served total (WA-11). BX-13 now reads through both 21 strips, and the full Playwright run is clean against the empty allow-list with every route within its limit.

## The base

Read by form 5 (21) from `21-PLAN-CHECK.md` "### The base" in every verify (`PHASE_21_BASE=4d34e541`; never copied from a summary; ruling 1). Every verify's base read and first-parent segment walk passed: no merge since the base.

## What was built

### Task 1 (tracer): the queue and its export filter by stage and working days in stage
- **Parser** (`collection-scope.ts`; ruling 13; F-B13): `REVIEW_FILTER_KEYS` gains `stage` and `ageBand`; `safeReviewStage` accepts exactly one of `OPEN_REQUEST_STAGES`, `safeReviewAgeBand` exactly one of `AGEING_BANDS` (both lists read at call time), and anything else (a released or returned stage, an unknown band, a list, an operator object) throws `AssessmentRequestQueryError` with its default reason `LIST_FILTER_INVALID`. `REVIEW_QUEUE_SORT_FIELDS` gains `inStage`. `AnalystReviewRead` gains `stage?` and `ageBand?`. The error class and the controller are unchanged (21-03's reason is passed by `find`).
- **SQL** (`review-queue-repository.ts`): `count`, `selectPage` and `hydrate` read `today` once per call (`utcToday(options.now?.() ?? new Date())`, or the caller's); when a filter or the order reads the stage, `joinLatestStage(connection, query, "r.id")`, then `whereCurrentStage` and `whereAgeBand(query, band, today)`. The `inStage` order is `CASE WHEN ?? IS NULL THEN 1 ELSE 0 END ASC` bound to `ls.request_id`, then `ls.entered_at` ascending for `desc` (longest first) and descending for `asc`, then the other keys and `r.id`. `hydrate` reads the page's latest rows in one query and sets each document's `inStage` through `projectInStage`; `projectAnalystReviewRequest` carries it after a shape check (null otherwise). No window function, date arithmetic, percentile or JSON operator (the verify's grep).
- **Export** (`export-views.ts`; ruling 12; F-W8): the queue export passes the pipeline's `today` to `count` and `selectPage`; `describe` adds `Stage: {requestStage label}` and `Time in stage: {ageBand label}` after `Notes`; `REQUESTS_SORT_LABELS.inStage` is `In stage`. No export column was added. Both `export-vocabulary.json` copies gain `requestStage` (21-04's eight labels) and `ageBand` (21-04's band words), byte-identical (`cmp`).
- **Contract** (form 7 (21); ruling 4): see "Contract delta and before-images" below.
- **Web**: `requestInStageSchema` (closed, eight stages) and `assessmentRequestQueueItemSchema.inStage` (nullable, required); `parseAssessmentRequestReviewQuery` reads `stage` and `ageBand` (closed, a wrong value dropped) and the sort enum gains `inStage:desc` and `inStage:asc`; `queueScopeParams` sends `filters[stage]` and `filters[ageBand]` on the list and `exportReviewRequests`.
- **The tracer gate.** Both auto-mode flags are false. Task 1's verify ran end to end on the committed tracer (EXIT=0) before Task 2's first file entered the tree.

### Task 2: the In stage column, filters, chips, phone line and filtered error; the Export's chips
- `assessment-list.tsx`: the `In stage` column (id `inStage`) after `Age`, `numeric: 'magnitude'` (right-aligned, `tabular-nums`): `formatWorkingDays(n)` over `requestStageLabel(stage)` as a caption, `Not recorded` in `text-foreground-secondary`; sortable, a first choice mapped to `inStage:desc`. `Stage` (`All stages`, the six open stages) and `Time in stage` (`Any time`, the five bands) selects after `Notes`; chips `Stage: Rework` and `Time in stage: Over 10 working days`; both in `clearedRequestFilters`, the URL and the filtered flag. The phone card adds `Rework · 12 working days in stage` when the stage is recorded. `ListFrame`'s error slot reads `listFilterRefusal(refusal.status, refusal.reason)`: a 400 renders ErrorState with `One of these filters isn’t recognised.` and a `Clear filters` link to the cleared queue (a new `hrefFor`, which `navigateFor` now uses); anything else keeps `Try again`.
- `lib/api/report-refusal-copy.ts` (form 15; pilot amendment 8): `listFilterRefusal(status, reason?)` and `LIST_FILTER_NOT_RECOGNISED`, plain and zod-free, importing no value from `refusal-copy.ts` (unchanged since the base); in `guardedFiles` (sorted).
- `column-choice-storage.ts`: `resolveColumnChoice` shows an offered, default-visible column that a stored choice's `order` does not name; a column the viewer hid (named in `order`, absent from `visible`) stays hidden.
- `assessment-list-chips.ts`: `reviewQueueFilterChips` adds the two chips, in the list's order; `export-actions.ts`: `stage` and `ageBand` are keys and closed keys of `reviewRequestsExportInputSchema`.
- Beyond the plan's list: the two queue pages pass the refused read's `status` and `reason` to the list, and the server skeleton's default headers gain `In stage` (deviation 4).

### Task 3: the Requestor's time with the Security Analyst, and WA-11
- `my-requests.ts`: `hydrate` reads the latest stage row of each owned request through `ownedRequests(connection, requestorId)` and `joinLatestStage`, still owner-bound, and `projectMyRequest` adds `inStage: projectInStage(latestStage, today)`. `/v1/my_requests` gains no parameter.
- Web: `myRequestItemSchema.inStage` (closed, nullable, required); `MyRequestItem.inStage?` with `MyRequestInStage` (optional in the type, so earlier fixtures still type; always served); `withSecurityAnalystFor(item)` and `withAnalystItemView`'s caption: an item the Security Analyst holds with a history reads `{number} · With the Security Analyst for {formatCalendarDays(n)}`, or `… since today` at 0; otherwise the submitted age; `own-requests-panel.tsx` unchanged. `request-table.tsx`'s `inStageCaption` adds `For {n} {day|days}, since {date}` under the next step in the cell and on the card. WA-11: `requestor-home.tsx` passes `risks: home.treatments?.listTotal ?? 0`.
- `navigation-and-home.spec.ts`: the Requestor Home split test reads `/ · With the Security Analyst (since today|for 1 day)$/`; nothing else in the spec changed.

## Contract delta and before-images (form 7 (21); ruling 4)

- `PHASE21_CONTRACT_DELTA.schemas`: `RequestStage`, `RequestInStage` (Task 1). No path, parameter, response, Function or grant.
- Each modified node's base image, written by `$S/write-before-images.sh` from `git show "$BASE":docs/references/specification.json`, after send back's entry, `after` the key before it at the base:
  1. `/paths/~1v1~1assessment_requests/get/parameters` (after `tags`): Phase 20's image restores the pre-20 list, but BX-13 pins the served (Phase 20) list, so the 21 strip must restore the base's.
  2. `/paths/~1v1~1assessment_requests~1export/get/parameters` (after `tags`): the same.
  3. `/components/schemas/AssessmentRequestQueueItem` (after `AssessmentRating`): no earlier delta images it.
  4. `/components/schemas/MyRequestItem` (after `MyRequestListResponse`; Task 3): phase17's image restores the pre-17 item; the 21 strip restores the base's for Phase 11's pins.
- The queue's 400 is still `$ref` `AssessmentBadRequest`, byte-identical; no image.
- `PHASE21_BEFORE_IMAGES_NOT_THIS_PLANS` lists the four after send back's (`PHASE21_QUEUE_IMAGES`); the removal test's strip-restore loop proves each restores the base node; each verify proved each image equals the base's node (no `BEFORE_DRIFT`, no `BEFORE_IMAGE_MISSING`).
- **Earlier-phase lines read through the 21 strip, values unchanged**: BX-13 (`specification` and `catalogue` now `withoutPhase21Specification(…)` and `withoutPhase21Catalogue(…)`; this plan owns the rewiring; `phase20-contract-after.json` unchanged and never regenerated, superseding 20-REVIEW-DISPOSITION's note that the follow-up amendment regenerates it); `PHASE11_MY_REQUESTS_ITEM_KEYS` and `PHASE11_MY_REQUESTS_ITEM_REQUIRED` (over `withoutPhase21Specification(specification).components.schemas.MyRequestItem`).
- **Positive Phase 21 pins** (a new test): `RequestStage`'s eight values, `RequestInStage`'s shape, the queue item's and My requests item's `inStage` (anyOf the component or null, last and required, item closed), the two filters' enums and their place before `sort` on both operations, `sort`'s description naming `inStage:desc`, the queue's 400, the queue filter descriptions naming `400 LIST_FILTER_INVALID` and the export's naming no reason, `/v1/my_requests` gaining no parameter.
- `USER_BEARER_OPERATION_COUNT` 129 and both digests unchanged; the 19.1, 17, 17.1, 17.2, 18 and 20 delta blocks and fixtures and `phase20-contract-after.json` unchanged since the base (each verify's checks).

## The stop and P21-E3's resolution

Task 3's first verify (`21-07-T3.log`, 4,090 s) passed every check before form 12's full run, which read `E2E expected=359 unexpected=10 flaky=0 skipped=41 allowed=0 listed=0`.
- **Eight of the failures** came from this plan's queue filter row, 1521px wide at 1440: `accessibility.spec.ts:334`, `assessment-navigation-lifecycle.spec.ts:269` and `:304`, `design-contract.spec.ts:133`, `request-notes.spec.ts:326` (COLLAB01) and `request-pick-up.spec.ts:351` (its unchanged `expectNoHorizontalOverflow`). Two more were `review-lists.spec.ts`'s cell indexes. Commit `f6dff13d` fixes both causes: the Stage and Time in stage selects now open the wrapping second row, and `review-lists.spec.ts` reads the In stage cell and `Submitted` at `nth(10)`. A targeted rerun proved the fix: 97 passed, 2 failed.
- **The two remaining failures** were the pinned `request-pick-up.spec.ts` `REQ08_REQUESTOR_SEES_ASSIGNEE` (desktop and mobile). Its line 2 pinned `Submitted (today|1 day ago) · Assigned to Bob Doe`, and §9's approved line replaces that wording. The brief makes a pinned spec a stop, so I committed `21-07-PROGRESS.md` (`fbe607ce`) and stopped.
- **P21-E3 (pilot, option 1).** `a472f766` changes only that assertion, to `^{number} · With the Security Analyst (since today|for 1 day) · Assigned to Bob Doe$`. `f601a3a5` amends the frozen gate's `pinned-specs` group once to admit exactly that change, recorded as `PHASE_21_GATE` in `21-PLAN-CHECK.md`. Executor decisions 1 to 11 are confirmed.
- **After the ruling.**
  - `request-pick-up.spec.ts` in both projects (`pickup.log`, `d1c8455c`): 20 passed, `EXIT=0`.
  - Task 3's verify: run once in full, with one change (deviation 8) (`21-07-T3b.log`, 4,019 s): `EXIT=0`.
  - This file supersedes and removes `21-07-PROGRESS.md`.

## Verification

`$S` is this worker's scratchpad `worker21/exec07`. Each verify was extracted byte for byte from the plan's `<automated>` blocks (`$S/21-07-T<k>-verify.sh`, `bash -n` clean) and run detached from the repository root on the committed tree. A verify passes only when its log's last line is `EXIT=0`. The listener probe printed nothing in any run.

| Run | Log | EXIT | Counts | Duration |
|---|---|---|---|---|
| E-1 before Task 1 (at `b84de24d`, before RED) | `e1-t1.log` | 0 | Playwright performance 19 passed | 1.8 min |
| Task 1 RED | `T1-red.log` | 1 | tsc, 9 errors: the new repository options, criteria and sort field missing | ~1 min |
| Task 1 GREEN pre-commit | `T1-green.log`, `T1-green2.log`, `T1-green3.log` | 1, 1, 0 | 152/147/5/0, then 152/151/1/0 (deviations 1 and 2), then buckets 18/18 and guards 85 files 1,992/1,980/0/12 | ~45 min |
| Task 1 web suite | `T1-web.log` | 0 | 363 files, 10,189 passed | ~4 min |
| **Task 1 verify** | `21-07-T1.log` | **0** | web 27 files, 1,425; targeted 152/152/0/0; guards 1,992/1,980/0/12; performance 19 passed | 936 s |
| Task 2 RED | `T2-red.log` | 1 | 15 failed, 285 passed | seconds |
| Task 2 web suite | `T2-web.log` | 0 | 364 files, 10,208 passed | ~4 min |
| **Task 2 verify** | `21-07-T2.log` | **0** | web 58 files, 1,987; typecheck, style check, lint; performance 19 passed | 131 s |
| Task 3 RED | `T3-red-web.log`, `T3-red.log` | 1, 1 | web 3 failed; Strapi 65/50/15/0 (the item key sets, the contract) | ~2 min |
| Task 3 GREEN pre-commit | `T3-green.log`, `T3-web.log`, `T3-lint.log`, `T3-form17.log` | 0 | targeted 121/121/0/0; guards 1,993/1,981/0/12; web 364 files, 10,212; lint; `FORM17_OK` | ~17 min |
| Task 3 verify, first | `21-07-T3.log` | 1 | the full run `E2E expected=359 unexpected=10 …` (see above) | 4,090 s |
| Targeted rerun on `f6dff13d` | `T3-retriage.log` | 1 | 97 passed, 2 failed (the pinned line) | 10.5 min |
| `request-pick-up.spec.ts` after P21-E3 | `pickup.log` | 0 | 20 passed (both projects) | 2.9 min |
| **Task 3 verify** (deviation 8) | `21-07-T3b.log` | **0** | `api:check`; web 18 files, 1,068, then the suite, 364 files, 10,212; typecheck, style check, lint; targeted 68/68/0/0; guards 1,993/1,981/0/12; the full run; form 14; form 17's two groups; the closed delta blocks; the clean tree | 4,019 s |

**The full run (form 12; ruling 20):** `E2E expected=370 unexpected=0 flaky=0 skipped=40 allowed=0 listed=0` (410 tests, 52.9 min), against the empty `21-playwright-allow-list.json`. No `NOT_ALLOWED`, `ALLOW_LIST_*`, `RUN_ERRORS` or `NO_TEST_PASSED`. The tree was clean after the run.

**The guards moved (form 6b).** The computed list stayed at 85 files: no new test joined or left it.
- **Task 1:** its tests rose from 1,989 to 1,992: two new `review-queue.unit` cases and the new contract test.
- **Task 3:** 1,993, from the new `my-requests.integration` case.
- **Other edits:** `review-queue-buckets.integration` and `review-queue.unit` otherwise changed only to name the item's new key and sort field.
- **Passing throughout:** `active-risk-readers.unit`, both `iam-write-discipline` files, `stage-history-guards.unit` and `contest-points-static.unit` passed in every run.

## Route bytes (forms 14 and 15; E-1)

| Route | E-1 before T1 (`b84de24d`) | T1 verify = E-1 before T2 (`c2086003`) | T2 verify = E-1 before T3 (`7c4e2332`) | Final full run (`d1c8455c`) | Limit |
|---|---|---|---|---|---|
| `/app` (Requestor; Security Analyst) | 234,656 | 234,657 | 234,678 | 234,681 | 300,000 |
| `/app/requests` | 279,848 | 279,851 | 279,910 | 280,695 (+785 vs T2: `request-table.tsx`'s caption and `metrics-format.ts`) | 300,000 |
| `/app/requests/{documentId}` | 283,367 | 283,361 | 283,382 | 283,387 | 300,000 |
| the editor | 415,231 | 415,236 | 413,950 | 413,954 | 460,000 |
| the Risks route | 299,736 | 299,735 | 299,780 | 299,783 | 460,000 |
| `/app/risks` | 289,866 | 289,867 | 289,926 | 289,929 | 300,000 |
| `/app/risks/{documentId}` | 274,158 | 274,159 | 274,181 | 274,185 | 295,000 |
| `/app/reports/risk-exposure` | 280,233 | 280,234 | 280,291 | 280,297 | 300,000 |
| `/app/assessments/{documentId}` | 284,811 | 284,808 | 284,849 | 284,850 | 300,000 |
| `/app/my-risks` | 278,795 | 278,796 | 278,837 | 278,840 | 300,000 |
| `/app/my-risks/{documentId}` | 286,288 | 286,284 | 286,311 | 286,311 | 300,000 |

E-1 before Tasks 2 and 3 is the previous task's verify measurement on its committed GREEN: a RED test that does not compile fails `next build` (21-04's decision 6). No route was over its limit, there was no `HEADROOM_FAIL`, and no budget or override changed. Every `ROUTE_BYTES` line of the final verify:

```
ROUTE_BYTES /app as the Requestor: 234681
ROUTE_BYTES /app as the Security Analyst: 234681
ROUTE_BYTES /app/requests as the Requestor: 280695
ROUTE_BYTES /app/requests/{documentId} as the Requestor: 283387
ROUTE_BYTES /app/review/assessments/{documentId} as the Security Analyst: 413954
ROUTE_BYTES /app/review/assessments/{documentId}/risks as the Security Analyst: 299783
ROUTE_BYTES /app/risks as the Security Analyst: 289929
ROUTE_BYTES /app/risks/{documentId} as the Security Analyst: 274185
ROUTE_BYTES /app/reports/risk-exposure as the Security Analyst: 280297
ROUTE_BYTES /app/assessments/{documentId} as the Requestor: 284850
ROUTE_BYTES /app/my-risks as the Secondary Requestor: 278840
ROUTE_BYTES /app/my-risks/{documentId} as the Secondary Requestor: 286311
```

**Form 17:** the two groups, extracted from the base's copy, passed before the last code commit (`T3-form17.log`) and in the final verify.

## Deviations from Plan

1. **[Rule 1 - Test conformance] The service identity keeps its queue read.** The plan says "Maya and the service identity are refused the queue as today (403)". Today, the service identity holds the analyst agent's queue read (200). The test asserts Maya 403, and that the service identity's read is unchanged (200, filters applied).
2. **[Rule 3 - Test conformance] Earlier tests name the new key.**
   - `review-queue-buckets.integration`: the item key list and two whole-row values.
   - `review-queue.unit`: the sort field list.
   - Fixtures that gain `inStage: null`: web `assessment-review-workflow.test.tsx`, `assessment-status-filters.test.tsx` and `request-service.test.ts`.

   All are outside the plan's file list.
3. **[Rule 3 - Verify] Two base comments matched the forbidden-SQL grep.** Two comments in `review-queue-repository.ts` read `approver (` and so matched `over \(`. They are reworded, with no code change, so Task 1's verify passes byte for byte.
4. **[Rule 2] Files outside the list, for the plan's behaviour:**
   - The two queue pages pass the refused read's `status` and `reason`, which the filtered error needs.
   - `assessment-list-skeleton.tsx`'s default headers gain `In stage`.
   - `request-domain.ts` types `MyRequestItem.inStage?`.
5. **[Rule 1 - Bug] The filter row overflowed at 1440,** which the full run found. Fixed in `f6dff13d`, together with `review-lists.spec.ts`'s two cell indexes. That spec is not pinned.
6. **[Process - X6] Each contract change was its own commit** (`ce6e885f`, `17b58a71`), before any Strapi run read it, as 21-03 and 21-05 did.
7. **[Process] Maya's read of Jane's request is 403 in Strapi** (the matrix's convention), not 404 (the web's not-found page). The test asserts 403, and the pilot's `9c1be5a6` corrects record 1 to match.
8. **[Rule 3 - Plan-text defect after P21-E3] Task 3's verify compares the gate with `PHASE_21_GATE`'s copy.**
   - **The defect:** the plan's line `test "$GS" = "$(tr -d '\r' < "$G")"` compares the working `21-gate-static.sh` with the base's copy. After the pilot's single amendment (`f601a3a5`), that comparison fails on any tree: `form17.sh`, which holds the same check, exited 1 at `d1c8455c`, and the comparison printed `BASE_DIFFERS`.
   - **The change:** `$S/21-07-T3-verify.p21e3.sh` is the plan's command with exactly that test replaced. It reads `PHASE_21_GATE` from `21-PLAN-CHECK.md` and tests the file against `git show "$GATE":"$G"`. The two groups are still extracted from the base's copy, as P21-E3 says form 17's extraction stands.
   - **Checked before the run:** the replaced comparison passed (`GATE_COPY_OK`) and both groups passed (`GROUPS_OK`).
   - **The run:** the variant ran in full on the committed tree to `EXIT=0` (`21-07-T3b.log`). It was not also run byte for byte, because that copy cannot pass at its last checks and the full run takes 67 minutes.
   - **For the pilot:** 21-17 and 21-18 carry the same base comparison. They may want the plan text amended the way 21-18 Task 4's wrapper was.

## Executor decisions (confirmed by the pilot in P21-E3)

1. The service identity's queue read is unchanged (deviation 1).
2. Strapi refuses another Requestor's request read with 403 (deviation 7).
3. The latest-row join is made only when a filter or the `inStage` order reads it; the counts and pages are the same as with the join always made.
4. Each row's `inStage` is projected in the queue's hydration and carried by `projectAnalystReviewRequest` after a shape check. So `collection-scope.ts` imports only the stage history's lists; a runtime import of the read module would leave `REVIEWABLE_REQUEST_STATUSES` unread at load.
5. `count`, `selectPage` and `hydrate` take an optional `today`, which the queue export passes (G-16).
6. In stage sorts longest first when it is first chosen (the DataTable toggles ascending first), then alternates.
7. The filtered error is ErrorState's heading with Z1's sentence and a `Clear filters` link to the cleared queue. Any other failure keeps `Try again`.
8. A column that a stored choice predates follows `resolveColumnChoice`'s existing order rule (after the stored columns); only its visibility follows its default.
9. My requests' caption shows for every item with a stage history, dated by the entry's UTC calendar date.
10. WA-11's `risks` is the needs-you list's served total whenever the treatments read is present.
11. BX-13 reads through both 21 strips, and `phase20-contract-after.json` is never regenerated.

The verify change (deviation 8) is new since P21-E3 and still needs the pilot's confirmation.

## For later plans

- **Queue repository:** `createReviewQueueRepository(strapi, { now? })` and `count`/`selectPage`/`hydrate(…, today?)`. Queue criteria take `stage` and `ageBand`; the sort field `inStage` exists. A queue ageing cell's link is the queue with `queue=open&stage=&ageBand=`, plus `assignee=me` for Yours. Its total equals the cell.
- **Contract:**
  - `PHASE21_CONTRACT_DELTA.schemas` holds `RequestStage` and `RequestInStage`.
  - `phase21-contract-before.json` holds five images, in order: send back, the queue's parameters, the export's parameters, `AssessmentRequestQueueItem` and `MyRequestItem`. The removal test lists the last four through `PHASE21_QUEUE_IMAGES`, which later plans extend.
  - BX-13 is rewired; later plans assert it and do not redo it.
- **Vocabulary families** `requestStage` and `ageBand` exist in both copies.
- **Family Z** is `lib/api/report-refusal-copy.ts` (`listFilterRefusal`, `LIST_FILTER_NOT_RECOGNISED`). 21-10 adds `reportRecordsRefusal` beside it, and 21-13 imports `listFilterRefusal` from it.
- **Queue filters:** the queue's first filter row is at its 1440 width. A new queue filter goes in the wrapping second row.
- **`assessment-list.tsx`:** `ListRefusal` and `refusal` exist. A list page passes `{ status, reason }` from its read's error.
- **Gate comparisons:** a later plan's verify that compares `21-gate-static.sh` with the base's copy meets deviation 8.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register.
- **T-21-16:** single exact closed values, refused with 400 `LIST_FILTER_INVALID`; the band cut-offs are bound as `Date`s.
- **T-21-17:** `inStage` rides only on the owner-scoped read; Maya's 403 and her absent row are asserted.
- **T-21-B2:** the export goes through the list's own parser and repository; its rows, About sheet and placement chips are asserted.
- **T-21-B3:** only BX-13 and Phase 11's two pins read through the 21 strip, with unchanged values. The closed fixtures and `phase20-contract-after.json` are unchanged since the base, and each before-image equals the base's node.
- **T-21-B4:** E-1 ran before every GREEN; family Z lives outside `refusal-copy.ts`; every route stayed within its limit.
- **T-21-SC:** no package was added.

## Commits

| Commit | Kind | Subject |
|---|---|---|
| `0cbbfbb6` | RED | test(21-07): expect the queue and its export to filter by stage and working days in stage |
| `ce6e885f` | contract | docs(21-07): publish the queue's stage and age band filters, its inStage sort and RequestInStage |
| `c2086003` | GREEN (tracer) | feat(21-07): filter the review queue and its export by stage and working days in stage |
| `5edc94a6` | RED | test(21-07): expect the queue's In stage column, filters and its Export's chips |
| `7c4e2332` | GREEN | feat(21-07): show time in stage on the review queue and filter it and its Export by it |
| `2293c862` | RED | test(21-07): expect the Requestor's time with the Security Analyst and Needs your action's served totals |
| `17b58a71` | contract | docs(21-07): publish MyRequestItem.inStage, the Requestor's time in the current stage |
| `5911952b` | GREEN | feat(21-07): tell a Requestor how long their request has been with the Security Analyst |
| `f6dff13d` | fix | fix(21-07): keep the queue's filter row within 1440 and read its In stage cell in the triage spec |
| `fbe607ce` | stop | docs(21-07): stop at Task 3's full run on the pinned request-pick-up line |
| `a472f766`, `f601a3a5`, `d1c8455c` | pilot (P21-E3) | the pinned line, the gate's one amendment, the record |
| (this file) | docs | docs(21-07): complete the queue ageing lists and the Requestor's time plan |

## TDD Gate Compliance

Each task has a `test(21-07)` RED commit that failed for its stated reason, followed by its GREEN commit(s), whose pre-commit runs and verify passed. No refactor commit was needed.

## Self-Check: PASSED

Every created file exists, and the task commits exist on `csrm`. The verify logs `21-07-T1.log`, `21-07-T2.log` and `21-07-T3b.log` end with `EXIT=0`. The tree was clean after each commit and after the full run.
