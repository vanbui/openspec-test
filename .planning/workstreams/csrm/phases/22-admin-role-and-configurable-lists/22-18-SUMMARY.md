---
phase: 22-admin-role-and-configurable-lists
plan: 18
subsystem: web
status: complete
tags: [nextjs, capabilities, navigation, reference-data, playwright, gate, pin-amendment]

requires:
  - phase: 22-04
    provides: "Strapi's split of reference data into read (the Security Analyst and the Admin) and manage (the Admin), with the Admin's FunctionAPI grants"
  - phase: 22-17
    provides: "the Admin development role and signInAsPersona(page, 'Admin')"
provides:
  - "the capabilities reference-data:read, reference-data:manage, configuration:manage and access-review:read, replacing administration:manage, anchored to Strapi served operations"
  - "the Admin's development grants: the Requestor's, the four capabilities and the four reference-list exports"
  - "read-only reference data for Security Analysts (lists with Export only, disabled record forms, no edit description) and the §2 change and view permission states"
  - "the Admin's navigation profile (Reference data and Administration), and the analyst-plus-Admin profile"
  - "the Admin refused every Phase 21 route, with a Requestor Home that shows no figures"
  - "the four specs moved to the Admin managing and Bob reading; the design-system conformance spec pinned in the frozen gate"
affects: [22-19, 22-20, 22-21, 22-29, 22-22, 22-30, 22-23, 22-24, 22-25]

actuals:
  tasks: 4
  commits: 12

tech-stack:
  added: []
  patterns:
    - "A reference route checks reference-data:read first (anyone else: the view state), then the collection, then reference-data:manage (a reader: the change state naming the collection)"
    - "The Risk Type form reads its control options through the Administration list read, which both readers and the Admin hold"

key-files:
  created:
    - apps/csrm/src/lib/performance/approved-copy/22-UI-SPEC.md
  modified:
    - apps/csrm/src/lib/capabilities/capability-adapter.ts
    - apps/csrm/src/lib/capabilities/strapi-capabilities.ts
    - apps/csrm/src/lib/capabilities/development-capabilities.ts
    - apps/csrm/src/config/navigation/navigation.ts
    - apps/csrm/app/(app)/app/admin/[collection]/page.tsx
    - apps/csrm/app/(app)/app/admin/[collection]/new/page.tsx
    - apps/csrm/app/(app)/app/admin/[collection]/import/page.tsx
    - apps/csrm/app/(app)/app/admin/[collection]/[documentId]/page.tsx
    - apps/csrm/src/features/administration/administration-workspace.tsx
    - apps/csrm/src/features/administration/administration-form.tsx
    - apps/csrm/src/features/administration/administration-service.ts
    - apps/csrm/src/components/states/states.tsx
    - apps/csrm/src/components/csrm/page-header.tsx
    - apps/csrm/e2e/administration-workflow.spec.ts
    - apps/csrm/e2e/design-system-conformance.spec.ts
    - apps/csrm/e2e/accessibility.spec.ts
    - apps/csrm/e2e/production-hardening.spec.ts
    - apps/csrm/e2e/exports-and-imports.spec.ts
    - .planning/workstreams/csrm/phases/22-admin-role-and-configurable-lists/22-gate-static.sh
    - .planning/workstreams/csrm/phases/22-admin-role-and-configurable-lists/22-PLAN-CHECK.md

key-decisions:
  - "P22-E7 (the pilot's ruling, 00d81c29d): Task 1's grep excludes approved-copy; the accepted deviations listed below"
  - "The Risk Type pages read their control options through the Administration list read, since the Admin does not hold the analysts' picker read"

requirements-completed: [ADMIN-07]

completed: 2026-12-12
---

# Phase 22 Plan 18: Reference data is the Admin's to change Summary

**The Admin manages reference data, and Security Analysts read and export it (D-24, ADMIN-07).** `administration:manage` is gone from the web. It is replaced by `reference-data:read`, `reference-data:manage`, `configuration:manage` and `access-review:read`, each anchored to Strapi's served operations. A Security Analyst's reference lists show Export only, with "Maintained by the Admin. You can read and export it."; the record forms are disabled, with no Edit, Save, retire or edit description. A reader at a new or import route sees §2's change state, "You don’t have permission to change {Collection}", with `Back to {Collection}`. Anyone else sees "You don’t have permission to view reference data". The Admin's sidebar holds My work, Reference data and Administration (Configuration, Divisions and units, Shared views, Role holders, Change log). The Admin is refused every Phase 21 route, and the Admin's Home is the Requestor's, with no figures.

## Accomplishments

- **Task 1.** The capabilities, the routes' read-then-manage order, the workspace's `canManage`, `PermissionDeniedState`'s optional `title`, and the form's `readOnly`, from the previous worker: RED `5ea408152`, GREEN `317bfe04f`. The P22-E7 ruling followed (`00d81c29d`). Then the P22-E7 fix, `8bb852e8b`: a reader's detail page omits the form's edit description. The fix was proven RED first by the new `it.each` in `administration-workflow.test.tsx` and the reader assertions in `risk-type-edit-route.test.tsx`.
- **Task 2.** `e2e-ui-state-route-authorization.test.tsx`'s "Admin isolation on analyst routes", `22e9f8bc6`. It signs in with the Admin's grants and covers:
  - the Reports index and all seven report keys;
  - the cycle-times, risk-trend and ai-assistance record pages;
  - the Risk Register (list and heat map);
  - Alerts and the four review lists;
  - the analyst Home.
  
  Each refuses before any analyst read. `HomePage` gives the Requestor Home, with no KPI tile, no Queue ageing, Reviews due or Failed AI runs, and no analyst link.
- **Task 3.** The Admin's navigation profile: RED `70044b50e` (`navigation.test.ts` "the Admin profile", five tests; `mobile-navigation.test.tsx`'s Admin drawer), GREEN `8fc257140`. The profiles are:
  - `adminNavigationProfile`: the Requestor's sections, then Reference data and Administration;
  - `analystAdminNavigationProfile`: the analyst's, with Administration after Reference data.
  
  `navigationProfileFor` chooses by `assessment:review`, then by `configuration:manage`. The five new icons load only with the navigation config.
- **Task 4.**
  - The specs moved to the Admin managing and Bob reading: `2594bc320`, and the selector and literal fix `117185d44`.
  - The Risk Type control-option fix, `b21e0de3c`, found by the restored Admin browser journey (deviation 8).
  - The pin, `ac7eddc42`, and `PHASE_22_GATE`, `8337e04e3`.

## Task Commits

1. Task 1:
   - `5ea408152` test(22-18): pin read-only reference data and the change permission state (previous worker)
   - `317bfe04f` feat(22-18): split reference data read and manage in the web (previous worker)
   - `00d81c29d` docs(22): P22-E7 rules 22-18 Task 1's self-contradicting grep; the approved copy is excluded (the pilot)
   - `8bb852e8b` fix(22-18): omit the edit description on a reader's reference detail
2. Task 2: `22e9f8bc6` test(22-18): prove the Admin gets no metrics and no analyst route
3. Task 3:
   - `70044b50e` test(22-18): pin the Admin's navigation profile
   - `8fc257140` feat(22-18): give the Admin Reference data and Administration in the sidebar
4. Task 4:
   - `2594bc320` test(22-18): move reference data management to the Admin in the specs
   - `b21e0de3c` fix(22-18): read the Risk Type form's controls through the Administration list
   - `ac7eddc42` chore(22-18): pin the design-system conformance spec in the frozen gate
   - `8337e04e3` docs(22-18): record PHASE_22_GATE after the conformance pin
   - `117185d44` test(22-18): prove the Admin manages and analysts read reference data

## Verification

| Run | Result | Tests | Pass | Fail | Skipped |
| --- | --- | --- | --- | --- | --- |
| Task 1 revised verify (P22-E7 form, after `8bb852e8b`): Vitest 28 files, typecheck, style check (0 violations), lint, the `administration:manage` grep, `cmp`, the performance spec, 19 routes | EXIT=0 | 1,145 + 25 | 1,145 + 25 | 0 | 0 |
| Task 2 verify (`22e9f8bc6`) | EXIT=0 | 63 | 63 | 0 | 0 |
| Task 3 verify (`8fc257140`): Vitest 19 files, typecheck, style, lint, the performance spec, 19 routes | EXIT=0 | 896 + 25 | 896 + 25 | 0 | 0 |
| The five changed specs, desktop, first run (`2594bc320`) | 2 failed (deviation 8) | 49 | 47 | 2 | 0 |
| `b21e0de3c` checks: Vitest `features/administration`, `lib/testing`, `lib/performance`; typecheck, style (0 violations), lint | pass | 949 | 949 | 0 | 0 |
| The five changed specs, desktop, rerun (`b21e0de3c`) | EXIT=0 | 49 | 49 | 0 | 0 |
| Task 4 verify, first run (`8337e04e3`) | EXIT=1 at the `You don’t have permission to change Controls` grep (deviation 9) | | | | |
| Task 4 verify (`117185d44`): the amendment proof, form 17, the four specs, the performance spec, 19 routes, a clean tree | EXIT=0 | 39 + 25 | 39 + 25 | 0 | 0 |

- **Task 4's specs:** `SPECS expected=39 unexpected=0 flaky=0 skipped=0`. No `PIN_DISAGREES` was printed. `lms-fixed-inputs` and `pinned-specs` both fail against the base, as they should.
- **Counts.** No Strapi source, specification, content type or LMS-owned file changed. No Strapi suite ran (the plan runs none).

## The pin amendment (ruling 24)

- `design-system-conformance.spec.ts`'s diff from the base hashes to `15d6138ba64b59827dca0369392e4606b3a25bb16c75a641c268bdcc6b04a480`, the plan's expected value. The diff is one line: the Create Risk Type link and the Import link became `header.getByRole('button', { name: 'Export Risk Types', exact: true })`.
- `ac7eddc42` replaced exactly the two `=unchanged` values, in `lms-fixed-inputs` and `pinned-specs`, and nothing else.
- `PHASE_22_GATE` moved from `9b7179f8853a388bba3d51ec874cbf336d15a571` to `ac7eddc4239ecb23d1cdd744797b66d9e0db2585` in `8337e04e3`, with the 22-18 line beneath it.

## Route bytes (E-1, form 14)

| Route, actor | E-1 before Task 1's GREEN (22-17's run, `08493820c`) | After Task 1 | E-1 before Task 3's GREEN | After Task 3 | After Task 4 (final) | Delta overall |
| --- | --- | --- | --- | --- | --- | --- |
| `/app`, Requestor | 239,979 | 240,000 (+21) | 240,000 | 240,844 (+844) | 240,841 | +862 |
| `/app`, Security Analyst | 239,979 | 240,000 (+21) | 240,000 | 240,844 (+844) | 240,841 | +862 |
| `/app/admin/controls`, Security Analyst | 265,688 | 265,881 (+193) | 265,881 | 266,725 (+844) | 266,722 | +1,034 |

- **Within limits.** All 19 routes are within their limits, with no `HEADROOM_FAIL` or `FLOOR_STOP`. The largest is `/app/review/assessments/{documentId}` at 414,975 (limit 460,000). `/app/risks/{documentId}` measures 274,956 (limit 295,000). No budget or override changed.
- **Task 3's +844** is the Administration section and its five icons in the shared navigation config.
- **Task 1's +193 on `/app/admin/controls`** is the workspace's read-only branch and the change state.

## Changed tests and why (D-27)

- **`capability-adapter.test.ts` and `strapi-capabilities.test.ts`** (RED `5ea408152`). The four capabilities replace `administration:manage`. Each is anchored to its served operations, and five anchors await 22-19..22-23.
- **`development-session-adapter.test.ts`** (`5ea408152`). 22-17's Admin case, "exactly the Requestor's", became "the Requestor's and the Admin's, no analyst grant" (P22-E7, accepted).
- **`administration-workflow.test.tsx`** (`5ea408152`, `8bb852e8b`). Read-only lists and records, and the change state. `8bb852e8b` adds the reader omits-the-edit-description `it.each`.
- **`risk-type-edit-route.test.tsx`** (`5ea408152`, `8bb852e8b`, `b21e0de3c`).
  - `5ea408152`: the Admin's grants, and the reader and change-state cases.
  - `8bb852e8b`: no edit description for a reader.
  - `b21e0de3c`: the options come from `listApplicableControlOptions`, never `listControls`, and a new case proves this for both pages.
- **`administration-service.test.ts`** (`b21e0de3c`). Three cases for `listApplicableControlOptions`:
  - the first page by number through the Administration query;
  - a saved selection beyond it read on its own, and a deleted one given no option;
  - any other failure fails the read (WR-207).
- **`navigation.test.ts`, `mobile-navigation.test.tsx` and `navigation-counts.test.ts`** (`5ea408152`, `70044b50e`). The analyst's reference links are now gated on `reference-data:read`. The Admin's profile and drawer are added.
- **`e2e-ui-state-route-authorization.test.tsx`** (`5ea408152`, `22e9f8bc6`). The grants rename, then Task 2's Admin isolation.
- **`interface-copy-guard.test.ts` and `approved-copy/`** (`5ea408152`). 22-UI-SPEC is the approved copy. The guard sanctions "Your workspace shows the work you can open." (P22-E7, accepted).
- **`administration-workflow.spec.ts`** (`2594bc320`, `117185d44`). The Admin creates and edits Risk Types, Controls, systems and assets, and runs the CSV imports, in the browser.
  - Bob reads each record with no Edit, Save or retire, and is refused new and import with the change state.
  - Jane gets the view state.
  - A new `@administration-read-only` describe covers Bob's four lists and records at 1440 and 375.
  - `117185d44` names the Controls change heading literally.
- **`design-system-conformance.spec.ts`** (`2594bc320`). The reader's Risk Types header holds Export only. The diff is pinned (above).
- **`accessibility.spec.ts`** (`2594bc320`).
  - The refusal strings are §2's view state.
  - The analyst sweep keeps the lists and records, and an Admin sweep covers the create forms, the record and the import.
  - The CSV guidance, keyboard and text-spacing import entries sign in as the Admin.
- **`production-hardening.spec.ts`** (`2594bc320`). The analyst's administration steps are the list and first record. A new Admin sweep covers new and import for all four collections.
- **`exports-and-imports.spec.ts`** (`2594bc320`). `startImportJourney` signs in as the Admin (deviation 6).

## Deviations from Plan

1. **P22-E7 (accepted):** the Admin's grants are the Requestor's, plus the four capabilities, plus the four reference-list exports.
2. **P22-E7 (accepted):**
   - five capability anchors await 22-19..22-23;
   - `PermissionDeniedState` gains an optional `title` (`states.tsx`);
   - `AdministrationForm` gains `readOnly` (`administration-form.tsx`);
   - 22-17's Admin case in `development-session-adapter.test.ts` changed;
   - the copy guard sanctions "Your workspace shows the work you can open.".
3. **P22-E7 (accepted), the routing rule:** new or import without read gives the view state. A reader at an unknown collection gets not-found. A reader at a known collection gets the change state with `Back to {plural}`.
4. ⚑ **The P22-E7 fix (`8bb852e8b`)**:
   - omitting the description for a reader also omits the systems' and assets' "Manage this organisational…" descriptions;
   - `PageHeader`'s `description` became optional, and `page-header.tsx` is not in the plan's file list.
5. ⚑ **Administration placement and prefetch:**
   - in the analyst-plus-Admin profile, Administration is inserted after Reference data (before the collapsed My own work), not appended at the end;
   - the Administration section prefetches on `intent`.
6. ⚑ **`exports-and-imports.spec.ts` changed** (not in the plan's list). Its import journeys opened the import page as Bob, who is now refused it, so they sign in as the Admin.
7. **E-1 before Task 3's GREEN reused Task 1's verify measurement**, because `git diff 8bb852e8b HEAD -- apps/csrm` held only test files at that point.
8. ⚑ **[Rule 1] `b21e0de3c`: the Risk Type pages read their controls through the Administration list.** The first run of the changed specs failed twice:
   - the Admin's Risk Type record showed the permission state (`accessibility.spec.ts:456`);
   - the create form offered "0 control options" (`administration-workflow.spec.ts:157`).
   
   Both pages read options through `GET /v1/controls` with no query. Strapi authorises that call as the analysts' picker read (`CSRM_RISK_OPERATIONS.listControls`, by `isSelectorQuery`), which the Admin does not hold. The new `listApplicableControlOptions` (`administration-service.ts`, not in the plan's list) reads the first 100 by number with `sort=controlNumber:asc`, the Administration list query the Admin and analysts both hold. Each saved selection beyond the first page is read with `GET /v1/controls/{id}`. There is no Strapi change.
9. ⚑ **`117185d44`: a literal assertion.** Task 4's verify greps the spec for `You don’t have permission to change Controls`. The helper built it from a template, so the first verify run stopped there. The controls test now asserts that heading literally.
10. **The Admin profile is not in the "labels equal headings" tests.** Its Administration pages and their headings arrive in 22-19 onward.

## Issues

- **Task 1's verify ran before `b21e0de3c`.** That commit changes two admin pages and the administration service. Its Vitest, typecheck, style and lint checks passed. Task 4's verify measured the routes after it (`/app/admin/controls` 266,722), but Task 1's verify was not rerun as a whole.
- **Mobile runs.** The specs ran on the desktop project only, as Task 4's verify does. The mobile `@journey` cases of the changed specs were not run separately.
- **Many reads for Risk Types with distant saved controls.** `listApplicableControlOptions` makes one detail read for each saved selection beyond the first 100 controls. A Risk Type with many such controls makes that many reads.
