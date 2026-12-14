---
phase: 22-admin-role-and-configurable-lists
plan: 23
subsystem: web, api
status: complete
tags: [nextjs, shared-views, admin, refusals, undo, reports, heat-map, risk-trend, throughput, queue-ageing, contract, playwright]

requires:
  - phase: 22-13
    provides: "the shared-view governance operations (list, rename, unshare, restore_sharing, transfer), SharedViewListResponse and SharedViewResponse, SHARED_VIEW_CHANGED, VIEW_OWNER_NOT_ELIGIBLE, SAVED_VIEW_NAME_TAKEN and SAVED_VIEW_LIMIT"
  - phase: 22-12
    provides: "the role holders read (listRoleHolders), used to mark the transfer picker's eligible owners"
  - phase: 22-30
    provides: "the last route-byte figures and the Undo patterns (a successful Undo shows no toast)"
provides:
  - "/app/admin/shared-views: the Admin's shared-view governance page, budgeted in the performance spec"
  - "Transfer, Rename and Stop sharing, each at once with Undo, with AA3 refusals through sharedViewRefusal in refusal-copy.ts"
  - "Phase 21's deferred UI items: the reasons under the heat map's and the trend's Not available, and the throughput median's sample line"
  - "The direction's Risk matrix axis-header exception (amendment 8)"
  - "AgeingTable.notRecorded served by Strapi (LW-06), read by the export, the report and the dashboard"
affects: [22-24, 22-25]

actuals:
  tasks: 4
  commits: 11

tech-stack:
  added: []
  patterns:
    - "A count the page shows is served with the list's own predicate, never derived; a table that does not add up is logged and drawn as served"

key-files:
  created:
    - apps/csrm/app/(app)/app/admin/shared-views/page.tsx
    - apps/csrm/app/(app)/app/admin/shared-views/loading.tsx
    - apps/csrm/src/features/shared-views/shared-views-domain.ts
    - apps/csrm/src/features/shared-views/shared-views-schema.ts
    - apps/csrm/src/features/shared-views/shared-views-service.ts
    - apps/csrm/src/features/shared-views/shared-views-actions.ts
    - apps/csrm/src/features/shared-views/shared-views.tsx
    - apps/csrm/src/features/shared-views/shared-views.test.tsx
  modified:
    - apps/csrm/e2e/performance.spec.ts
    - apps/csrm/src/features/contract-response-parity.test.ts
    - apps/csrm/src/lib/performance/zod-client-boundary.test.ts
    - apps/csrm/src/lib/api/refusal-copy.ts
    - docs/references/served-operations.json
    - apps/csrm/src/features/risks/risk-heat-map.tsx
    - apps/csrm/src/features/risks/risk-heat-map.test.tsx
    - apps/csrm/src/features/reports/leadership-view.tsx
    - apps/csrm/src/features/reports/leadership-view.test.tsx
    - apps/csrm/src/features/reports/risk-trend-report.tsx
    - apps/csrm/src/features/reports/risk-trend-report.test.tsx
    - apps/csrm/src/features/reports/report-presentation.ts
    - apps/csrm/src/features/reports/report-presentation.test.ts
    - apps/csrm/src/features/reports/report-views.test.tsx
    - docs/design/csrm-design-direction.md
    - apps/backend/src/api/csrm-analyst-insight/services/cycle-times-repository.ts
    - apps/backend/src/csrm/exports/report-tables.ts
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/fixtures/phase22-contract-before.json
    - apps/backend/tests/cycle-times-repository.integration.test.ts
    - apps/backend/tests/review-queue-ageing.integration.test.ts
    - apps/backend/tests/exports.integration.test.ts
    - apps/csrm/src/features/reports/report-schema.ts
    - apps/csrm/src/features/reports/report-schema.test.ts
    - apps/csrm/src/features/reports/queue-ageing.test.tsx
    - apps/csrm/src/features/reports/test-fixtures.ts
    - apps/csrm/src/features/analyst-dashboard/analyst-dashboard-presentation.ts
    - apps/csrm/src/features/analyst-dashboard/analyst-dashboard-presentation.test.ts
    - apps/csrm/src/features/analyst-dashboard/analyst-dashboard.test.tsx
    - apps/csrm/src/features/analyst-dashboard/analyst-dashboard-service.test.ts

key-decisions:
  - "The transfer picker searches people through the existing searchActiveUsersAction and marks as eligible only the active Security Analysts from the role holders read. If that read fails, no one is marked and Strapi's VIEW_OWNER_NOT_ELIGIBLE decides."
  - "Queue ageing's notRecorded is served with the queue's ageBand=not-recorded predicate. When a table does not add up, Strapi logs it once per table and serves it as counted; the page draws the gap."
  - "Phase 21's cycle-times pin reads the specification through the 22 strip, as 22-03 did for the reason enums."

requirements-completed: [ADMIN-07]

completed: 2026-12-12
---

# Phase 22 Plan 23: The Admin's shared views, Phase 21's deferred interface items, and queue ageing's served Not recorded count Summary

**The Admin can now transfer, rename and stop sharing shared register views from the app, each change applied at once with Undo, on a budgeted route. Phase 21's two `Not available` states now say why, and the throughput median now shows its sample line. Queue ageing's Not recorded figure is now Strapi's own count, equal to the list its link opens (D-20, D-24, D-25; ruling 28; P22-E1 item 8; LW-06).**

- **Shared views (`/app/admin/shared-views`; 22-UI-SPEC §8, §12 AA3).**
  - **Access.** The page checks `configuration:manage` before any read. A 403 renders the permission state.
  - **Table and filter.** The table lists View, Owner, Shared, Last changed and the actions. Owner notes read `Inactive` or `No longer a Security Analyst`. `Shared` shows the instant, or `Before {date}` for a view shared before that instant was recorded. One checkbox filter, `Owner: needs a new owner`, writes `owner=needs-replacing`.
  - **States.** The first-use empty state is `No shared views yet`. The filtered empty state and the error state use the shared states, with the noun `shared views`.
  - **Phone.** Each view is a card with its three actions as outline pills.
  - **Transfer.** The dialog is `Transfer “{name}”`, with a `New owner` picker hinted `Only an active Security Analyst can own a shared view.`. Anyone else is disabled with the note `Not an active Security Analyst`. The row changes at once, with the toast `Transferred “{name}” to {owner}.` and Undo, which sends `undoOf`.
  - **Rename.** The `Rename view` dialog has a `View name` field (80 characters max) and a `Save view` button. Undo renames the view back.
  - **Stop sharing.** The row is removed at once; Undo calls `restore_sharing` and puts the row back where it was.
  - **Refusals.**
    - `SHARED_VIEW_CHANGED` and 404 roll the row back and toast with `Refresh page`.
    - `VIEW_OWNER_NOT_ELIGIBLE` and `SAVED_VIEW_NAME_TAKEN` reopen their dialog with the input kept and a field message.
    - `SAVED_VIEW_LIMIT` names the new owner.
    - Anything else rolls back and toasts with `Try again`.
- **Phase 21's deferred items (pilot amendments 6–8).**
  - **Heat map.** Under its `Not available`: `{n} Risks match, and the heat map counts at most 25,000. Narrow the search or filters.`
  - **Risk trend.** Both the leadership view's trend and the Risk trend report read, under `Not available`: `The trend is over its counting limits, so no partial figure is shown.`
  - **Throughput median.** The `Median days to release` tile now uses 21 §2.3's sample line, as the 90th percentile does: `Across {k} releases`, plus ` Newest 5,000 only.` when the sample is capped, plus the submission-date fallback line. A null median keeps `No release in this period has a submission date.`.
  - **Direction.** The Risk matrix entry gains the axis-header exception sentence. `risk-matrix.tsx` is unchanged.
- **Queue ageing (LW-06).**
  - **Served count.** `AgeingTable` gains the required `notRecorded`, counted with the review queue's `ageBand=not-recorded` predicate. `predatingOpen` is the team's count. A read with no viewer serves `yours` as `{ rows: [], total: 0, notRecorded: 0 }`.
  - **A table that does not add up.** An open request whose latest stage row is outside the open stages counts in `total` only. Strapi logs `CSRM queue ageing does not add up: {total} open, {inRows} in stage rows, {notRecorded} not recorded.` and serves the figures as counted.
  - **Readers.** The export's `Not recorded` row, the report's and the dashboard's `ageingTableView`, and the web parser all read the served count.

## Task Commits

1. Task 1:
   - `0d00c8da9` test(22-23): budget the shared views route
   - `8e635c918` test(22-23): pin transferring a shared view in the app
   - `55f18d1db` feat(22-23): let the Admin hand shared views to new owners
2. Task 2:
   - `e5fc506d4` test(22-23): pin shared-view rename, unshare, refusals and states
   - `e35284c1a` feat(22-23): rename and stop sharing views with Undo
   - `6615a0f18` fix(22-23): keep the shared views first-use copy in the table's own module
3. Task 3:
   - `d7ee2f705` test(22-23): pin Phase 21's deferred interface copy
   - `54b4ce582` fix(22-23): give Phase 21's Not available a reason and the throughput median its sample line
   - `dd759deee` docs(22-23): record the risk matrix's axis-header exception in the direction
4. Task 4:
   - `8fb03efd2` test(22-23): pin queue ageing's served Not recorded count
   - `66e364f3c` fix(22-23): serve queue ageing's Not recorded count (LW-06)

| RED commit | Failed |
| --- | --- |
| Task 1 (`8e635c918`) | 2 of 2 files (import errors; the implementation was moved out for the run) |
| Task 2 (`e5fc506d4`) | 8 of 20 |
| Task 3 (`d7ee2f705`) | 7 of 362 (5 files) |
| Task 4 (`8fb03efd2`) | Web: 4 of 354 (3 files). Strapi: the tests tsconfig fails, with 8 TS2339 errors (`notRecorded` is not on `AgeingTable`) |

## Verification

| Run | Result | Counts |
| --- | --- | --- |
| `served-operations:write` (before `55f18d1db`) | EXIT=0 | `generatedAt` changed, and `webCallers` was added to the 5 shared_views operations; `lms` unchanged; committed |
| Task 1 verify (`55f18d1db`) | EXIT=0 | Vitest 419/419 (2 files); typecheck, style check (0 violations), lint; node --test 16/16; Playwright performance 36/36; 29 ROUTE_BYTES within limits |
| Task 2 verify (`e35284c1a`), first run | EXIT=1 | Vitest 996/996 (9 files), typecheck, style and lint passed. The copy grep `No shared views yet` in `shared-views.tsx` failed: the copy sat in `shared-views-domain.ts`. Fixed in `6615a0f18` |
| Task 2 verify rerun (`6615a0f18`) | EXIT=0 | Vitest 996/996 (9 files); typecheck, style, lint; Playwright performance 36/36; 29 ROUTE_BYTES within limits |
| Task 3 verify (`dd759deee`) | EXIT=0 | Vitest 362/362 (18 files); full web suite 378 files, 11,016 tests; typecheck, style, lint; copy and direction greps; `risk-matrix.tsx` unchanged; form 17; Playwright performance 36/36; 29 ROUTE_BYTES within limits |
| Task 4 targeted Strapi list (before `66e364f3c`) | 191/192, then fixed | `contract-catalogue`'s Phase 21 cycle-times pin read the live `AgeingTable` keys. It now reads through the 22 strip (see Deviations). Rerun: contract-catalogue 62/62 |
| Form 6b guards (before `66e364f3c`) | 2,093 pass, 1 fail of 2,107 | `lms-transport-contract.unit` compares the working specification with `HEAD`'s, so it fails on any uncommitted spec change. The Task 4 verify reran it on the committed tree |
| Task 4 verify (`66e364f3c`) | EXIT=0 | `api:check` and catalogue copies equal; Vitest 899/899 (22 files: reports, analyst dashboard, contract parity and chain); full web suite 378 files, 11,019 tests; typecheck, style (0 violations), lint; grading build and tests tsconfig; targeted Strapi list (7 files) 192/192; form 6b guards 2,094 pass, 0 fail of 2,107; source, spec and image greps; served 223, settings unchanged; closed deltas and fixtures equal to the base; budgets unchanged; Playwright performance 36/36; 29 ROUTE_BYTES within limits; form 17; clean tree |

No content type, LMS-owned file, gate, approved copy or closed delta changed. `PHASE_22_GATE` did not move. The served count stays 223 (no route added) and settings stay 133.

## Route bytes (E-1, form 14)

The "before" figures come from Task 1's verify at `55f18d1db`: the last GREEN before `refusal-copy.ts` or any report file changed, measured fresh. A RED commit cannot build, because `next build` type-checks test files.

| Route, actor | Before (`55f18d1db`) | Task 4 verify (`66e364f3c`) | Change |
| --- | --- | --- | --- |
| `/app`, Requestor | 240,859 | 240,858 | -1 |
| `/app`, Security Analyst | 240,859 | 240,858 | -1 |
| `/app/requests`, Requestor | 281,657 | 281,656 | -1 |
| `/app/requests/{documentId}`, Requestor | 284,785 | 285,069 | +284 |
| `/app/review/assessments/{documentId}`, Security Analyst | 414,900 | 415,195 | +295 |
| `/app/review/assessments/{documentId}/risks`, Security Analyst | 301,305 | 301,395 | +90 |
| `/app/risks`, Security Analyst | 286,859 | 286,858 | -1 |
| `/app/risks/{documentId}`, Security Analyst | 275,416 | 275,413 | -3 |
| `/app/reports/risk-exposure`, Security Analyst | 278,260 | 278,253 | -7 |
| `/app/assessments/{documentId}`, Requestor | 284,677 | 284,676 | -1 |
| `/app/my-risks`, Secondary Requestor | 279,745 | 279,744 | -1 |
| `/app/my-risks/{documentId}`, Secondary Requestor | 287,675 | 287,969 | +294 |
| `/app/risks?display=heat-map`, Security Analyst | 286,859 | 286,858 | -1 |
| `/app/reports/cycle-times`, Security Analyst | 278,260 | 278,253 | -7 |
| `/app/reports/{reportKey}/records`, Security Analyst | 270,047 | 270,046 | -1 |
| `/app/reports/risk-trend`, Security Analyst | 278,260 | 278,253 | -7 |
| `/app/reports/ai-assistance`, Security Analyst | 278,260 | 278,253 | -7 |
| `/app/reports`, Security Analyst | 268,107 | 268,106 | -1 |
| `/app`, Admin | 240,859 | 240,858 | -1 |
| `/app/admin/role-holders`, Admin | 277,249 | 277,248 | -1 |
| `/app/admin/change-log`, Admin | 272,216 | 272,215 | -1 |
| `/app/admin/configuration`, Admin | 247,013 | 247,012 | -1 |
| `/app/admin/configuration/risk-scale`, Admin | 271,602 | 271,602 | 0 |
| `/app/admin/configuration/risk-appetite`, Admin | 271,602 | 271,602 | 0 |
| `/app/admin/configuration/review-policy`, Admin | 256,461 | 256,461 | 0 |
| `/app/admin/configuration/ai-data-policy`, Admin | 256,461 | 256,461 | 0 |
| `/app/admin/configuration/record-retention`, Admin | 256,461 | 256,461 | 0 |
| `/app/admin/divisions`, Admin | 254,606 | 254,908 | +302 |
| `/app/admin/shared-views`, Admin | 279,243 | 288,115 | +8,872 |

- **Within limits.** All 29 routes are within their limits, with no `HEADROOM_FAIL` or `FLOOR_STOP`. No budget or override changed.
- **`/app/admin/shared-views`** grows by 8,872 bytes (279,243 to 288,115) with Task 2's rename and stop-sharing dialogs and `sharedViewRefusal`. That is 11,885 under its 300,000 limit.
- **Five routes grow by 90 to 302 bytes:** `/app/requests/{documentId}` (+284), `/app/review/assessments/{documentId}` (+295), `/app/review/assessments/{documentId}/risks` (+90), `/app/my-risks/{documentId}` (+294) and `/app/admin/divisions` (+302). They import `refusal-copy.ts`, which gained `sharedViewRefusal` in Task 2 (measured from Task 2's verify onward). Every other route moves by 7 bytes or less.
- **Task 2's and Task 3's verifies** measured within ±12 bytes of these figures (for example `/app`, every actor: 240,858 at Task 2, 240,856 at Task 3).

## Deviations from Plan

1. ⚑ **New file `shared-views-domain.ts`** (zod-free), not in the plan's list. The Server Component page needs the heading, the query reader and the page sizes, and a server page cannot import values from a `'use client'` module. The first-use copy stays in `shared-views.tsx`, where Task 2's verify greps it (`6615a0f18`).
2. ⚑ **Transfer eligibility comes from the role holders read** (`listRoleHolders`, `role: 'security-analyst'`, `status: 'active'`, up to 10 pages of 100). The picker reuses `searchActiveUsersAction` (assessment-actions) rather than adding a new search action.
3. ⚑ **Files outside the plan's list:**
   - `zod-client-boundary.test.ts` (the new route; standing lesson);
   - `report-views.test.tsx` (the throughput median's accessible name changes with its sample line);
   - `report-presentation.ts`'s `zeroedReport` placeholder (gains `notRecorded: 0`);
   - the unused `MedianDaysToRelease` alias, which was removed.
4. ⚑ **The Phase 21 cycle-times pin in `contract-catalogue.integration.test.ts`** now reads the specification through `withoutPhase22Specification`, as 22-03 did for the reason enums. Its assertions are unchanged, which is the plan's "with the delta's line and the base image stripped, Phase 21's contract assertions pass unchanged".
5. ⚑ **One Strapi warning per table.** The ageing read logs once for each table that does not add up, team or Yours. The inconsistent-data test keeps Bob's table consistent, so it asserts exactly one warning.
6. ⚑ **The Task 2 RED test needed one adjustment.** Two refusal tests looked for the table behind a modal dialog, which hides it from the accessibility tree. They now read it with `hidden: true`. This was found at GREEN and committed with it.
7. **`Before {date}`** uses the view's `updatedAt` date: sharing happened at or before it.
8. **A successful Undo shows no toast** (as in 22-30). When `changeId` is null, a transfer toasts without Undo and a rename shows no toast.
9. ⚑ **Copy the UI-SPEC does not give:**
   - `SAVED_VIEW_NAME_TAKEN`: `{owner} already has a view called “{name}”.`;
   - `SAVED_VIEW_LIMIT`: `{new owner} already has 50 views of this table. Choose someone else.`;
   - the retryable sentences `We couldn’t {rename|stop sharing|transfer} “{name}”. It’s back where it was.` and `We couldn’t undo the change to “{name}”.`;
   - the 403 sentence `CSRM’s configuration is maintained by the Admin.` (reused from AA1);
   - `Rename view` / `View name` (from 18);
   - the filter label `Owner: needs a new owner`;
   - the phone card's `Shared ` prefix;
   - the accessible names `Rename|Stop sharing|Transfer {name}`;
   - the count label `shared view(s)`.
10. **The specification's `AgeingTable` description** now says how `notRecorded` is counted, and the new property has its own description.

## Issues

- **Mobile.** Only the desktop project ran; the phone cards are proven by unit tests only.
- **Stale role holders.** The picker's eligibility is read when the page loads. A role change after that is caught by Strapi's `VIEW_OWNER_NOT_ELIGIBLE`, which reopens the dialog.
