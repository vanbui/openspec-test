---
phase: 22-admin-role-and-configurable-lists
plan: 19
subsystem: web
status: complete
tags: [nextjs, access-review, change-log, role-holders, exports, home, playwright]

requires:
  - phase: 22-12
    provides: "GET /api/v1/role_holders, GET /api/v1/configuration_changes, their exports and spec components, with unreadable rows served in place (P22-E1 item 2)"
  - phase: 22-17
    provides: "signInAsPersona(page, 'Admin')"
  - phase: 22-18
    provides: "access-review:read, the Administration navigation items, approved-copy/22-UI-SPEC.md"
provides:
  - "/app/admin/change-log: the change log with filters, the details sheet, phone cards, unreadable rows and the page note, and Export"
  - "/app/admin/role-holders: the read-only notice, the four role summaries, the People table with notes and held-since lines, and Export"
  - "configurationChangeItemSchema (the change or unreadable union) for 22-20's recentChanges"
  - "ChangeHistorySheet({ subjectType, subjectRef, title }) for 22-20 and the reference records"
  - "the Admin's Administration section on Home, read only with access-review:read"
  - "KeyRouteEntry.actor accepts the Admin; three Admin routes measured"
affects: [22-20, 22-21, 22-25]

actuals:
  tasks: 3
  commits: 9

tech-stack:
  added: []
  patterns:
    - "An access review route checks access-review:read before any read; a 403 renders the same permission state"
    - "A record's history is read on demand by a server action over the change log read filtered to the subject"

key-files:
  created:
    - apps/csrm/app/(app)/app/admin/change-log/page.tsx
    - apps/csrm/app/(app)/app/admin/role-holders/page.tsx
    - apps/csrm/src/features/access-review/access-review-domain.ts
    - apps/csrm/src/features/access-review/access-review-schema.ts
    - apps/csrm/src/features/access-review/access-review-service.ts
    - apps/csrm/src/features/access-review/access-review-actions.ts
    - apps/csrm/src/features/access-review/change-log.tsx
    - apps/csrm/src/features/access-review/role-holders.tsx
    - apps/csrm/src/features/access-review/change-history-sheet.tsx
    - apps/csrm/src/features/access-review/administration-home-section.tsx
    - apps/csrm/src/features/access-review/access-review.test.tsx
  modified:
    - apps/csrm/src/features/exports/export-actions.ts
    - apps/csrm/src/features/exports/export-actions.test.ts
    - apps/csrm/src/features/contract-response-parity.test.ts
    - apps/csrm/src/lib/performance/interface-copy-guard.test.ts
    - apps/csrm/src/lib/performance/zod-client-boundary.test.ts
    - apps/csrm/src/features/home/requestor-home.tsx
    - apps/csrm/src/features/home/requestor-home-service.ts
    - apps/csrm/src/features/home/requestor-home-presentation.ts
    - apps/csrm/src/features/home/requestor-home.test.tsx
    - apps/csrm/app/(app)/app/page.tsx
    - apps/csrm/e2e/performance.spec.ts
    - docs/references/served-operations.json

key-decisions:
  - "A user subject links to role holders with role=all, since the role holders read has no person filter"
  - "The role summaries' bound is max 4 only, as RiskScale's bands are, because the parity payload holds one item"
  - "ChangeHistorySheet reads through a new server action, access-review-actions.ts"

requirements-completed: [ADMIN-08]

completed: 2026-12-12
---

# Phase 22 Plan 19: The access review Summary

**The Admin can see who holds each CSRM role and every recorded change (D-07, D-12, D-24).**

- **`/app/admin/change-log`.** It checks `access-review:read` before any read. Anyone without it, and any Strapi 403, sees §2's "You don’t have permission to view the access review".
  - **Filters.** Area, Subject, Changed by (an origin or a person through the person picker) and From/To, kept in the address.
  - **The table.** A DataTable, newest first, with a sticky `When` column and phone cards.
  - **The details sheet.** Titled `Change on {instant}`, with the definition list, the whole `Field`/`Before`/`After` table, and `Show this import’s changes` for a batch.
  - **What is never hidden (P22-E1 item 2).** A departed person reads `{name} (deleted user)` as text. An unreadable change keeps its place with `Couldn’t be read` and `Not recorded` cells, a one-line sheet, and the page note above the table.
- **`/app/admin/role-holders`.** It shows:
  - the read-only notice;
  - the four role summaries, each with a figure link to its holders;
  - the People DataTable, with role tags, held-since lines (`since before` before recording began), the identity link and X-79's review notes.

  It has no control that changes a role.
- **Export.** Both pages offer it, through `exportRoleHoldersAction` and `exportChangeLogAction`.
- **`ChangeHistorySheet`.** It lists one subject's changes when it opens, and links `Open in the change log`.
- **The Admin's Home.** It gains `Administration` after `Needs your action`: the review-notes total, the last change, and Configuration. It is read only with `access-review:read`, and if it fails, only that section fails.

## Task Commits

1. Task 1:
   - `ef771c3dd` test(22-19): pin the change log screen
   - `bd7a8659f` feat(22-19): show the Admin the change log
   - `9fabc06f2` test(22-19): measure the change log as the Admin
2. Task 2:
   - `08e763df6` test(22-19): pin role holders and the access review exports
   - `1ce2bd4cc` feat(22-19): show and export who holds each CSRM role
   - `2b0a3ad5e` test(22-19): measure role holders as the Admin
3. Task 3:
   - `324c8ad2d` test(22-19): pin record history and the Admin's Home section
   - `cf9366402` feat(22-19): add record history and the Admin's Home section
   - `290ab2764` test(22-19): measure the Admin's Home

Each RED commit failed as intended before its GREEN: the missing module imports, plus the Home and export-action assertions.

## Verification

| Run | Result | Tests | Pass | Fail | Skipped |
| --- | --- | --- | --- | --- | --- |
| `served-operations:write`, Task 1 (before `bd7a8659f`) | EXIT=0 | 16 | 15 | 0 | 1 |
| Task 1 verify (`9fabc06f2`): Vitest 8 files, typecheck, style (0 violations), lint, the greps, `cmp`, budgets, served-operations integration, the performance spec, 20 routes, clean tree | EXIT=0 | 1,016 + 16 + 26 | all | 0 | 0 |
| `served-operations:write`, Task 2 (before `1ce2bd4cc`) | EXIT=0 | | | 0 | |
| Task 2 verify (`2b0a3ad5e`): Vitest 13 files, as Task 1, the `Assign role/Grant/Revoke` grep, 21 routes | EXIT=0 | 1,253 + 16 + 27 | all | 0 | 0 |
| E-1 run before Task 3's GREEN (`324c8ad2d`) | EXIT=1: the web server's build failed type-checking the RED tests (deviation 5) | | | | |
| Task 3 verify (`290ab2764`): Vitest 11 files, the full web suite, typecheck, style, lint, the greps, budgets, form 17, the performance spec, 22 routes, clean tree | EXIT=0 | 771 + 10,722 + 28 | all | 0 | 0 |

- **Form 17.** `lms-fixed-inputs` and `e2e-helpers` ran from `PHASE_22_GATE`'s copy (`ac7eddc42`) before `290ab2764`, and passed. They passed again inside Task 3's verify.
- **Counts.** No Strapi source, specification, content type, LMS-owned file or e2e helper changed. `served-operations.json` gained four `webCallers` entries, all `src/features/access-review/access-review-service.ts`, and nothing under `lms`.

## Route bytes (E-1, form 14)

| Route, actor | Before (22-18's final) | After Task 1 | After Task 2 (E-1 before Task 3's GREEN) | After Task 3 (final) |
| --- | --- | --- | --- | --- |
| `/app`, Requestor | 240,841 | 240,842 | 240,797 | 240,795 |
| `/app`, Security Analyst | 240,841 | 240,842 | 240,797 | 240,795 |
| `/app`, Admin | | | | 240,795 |
| `/app/admin/change-log`, Admin | | 270,042 | 272,139 | 272,137 |
| `/app/admin/role-holders`, Admin | | | 277,592 | 277,590 |
| `/app/admin/controls`, Security Analyst | 266,722 | 266,723 | 266,678 | 266,676 |

- **Within limits.** All 22 routes are within their limits, with no `HEADROOM_FAIL` or `FLOOR_STOP`. The largest is `/app/review/assessments/{documentId}` at 414,448 (limit 460,000), and `/app/risks/{documentId}` measures 275,358 (limit 295,000). No budget or override changed.
- **`/app` did not move.** The Administration section is a Server Component. Its only client pieces, `LocalInstant` and `RetryableErrorState`, are already on Home's first load. The Admin's `/app` equals the Requestor's.
- **The change log's +2,097 in Task 2** is the Export button's client code on that page.

## Changed tests and why (D-27)

- **`contract-response-parity.test.ts`.**
  - `bd7a8659f`: the access review module joins the inventory and the sorted module list.
  - `1ce2bd4cc`: "registers all twelve export operations" became "fourteen", and lists `GET /v1/configuration_changes/export` and `GET /v1/role_holders/export`.
- **`export-actions.test.ts`.**
  - `08e763df6`: the access review mocks and three cases.
  - `1ce2bd4cc`: the module's action list gains `exportChangeLogAction` and `exportRoleHoldersAction`.
- **`interface-copy-guard.test.ts`** (`bd7a8659f`). `guardedDirectories` gains `src/features/access-review`, with its Phase 22 comment.
- **`zod-client-boundary.test.ts`** (`bd7a8659f`, `1ce2bd4cc`). The two new routes join `routesWithoutClientValidation`, because the classification test requires every route under `app/(app)` to be listed. This file is not in the plan's list.
- **`requestor-home.test.tsx`** (`324c8ad2d`). It mocks the access review service, and adds the Administration section's four cases.
- **`performance.spec.ts`** (`9fabc06f2`, `2b0a3ad5e`, `290ab2764`). The actor change, then one entry per commit.

## Deviations from Plan

1. ⚑ **A user subject links to `/app/admin/role-holders?role=all`.** The plan says "role holders filtered to the person", but the role holders read takes no person filter.
2. ⚑ **The role summaries' parser checks `max(4)` only.** The contract says exactly 4. The parity generator emits one array item, so `.min(4)` fails parity. This follows the precedent of `RiskScale.bands` and `exposureByAssessmentType`.
3. ⚑ **A new server action file, `access-review-actions.ts`** (not in the plan's list). `readChangeHistoryAction` lets `ChangeHistorySheet` read when it opens, as X-29's risk history does.
4. ⚑ **Files and helpers outside the plan's list:**
   - `zod-client-boundary.test.ts` (above);
   - `app/(app)/app/page.tsx`, which passes `granted` to `RequestorHomeContent`;
   - `requestor-home-presentation.ts`, for the optional `administration` field;
   - `getRequestorHome(granted)`, which takes the viewer's capabilities, and checks `access-review:read` there.
5. ⚑ **E-1 before Task 3's GREEN uses Task 2's verify measurement** (`2b0a3ad5e`: 240,797 for both actors). The run on the RED commit `324c8ad2d` could not start: `next build` type-checks the test files, which import modules that did not yet exist. `/app`'s source is the same at both commits, because the RED commit changed only tests.
6. **The role holders "Review notes: any" filter is a checkbox labelled with the spec's chip text.** The role-holders link label is set with `aria-label`, because jsdom dropped the leading space of an sr-only suffix.
7. **The role holders' unfiltered empty state** reads `No role holders` · `Nobody holds a CSRM role yet.`. §9 names only the filtered empty state.
8. **The change history sheet's empty description.** A setting uses §5's "These are CSRM’s default values."; any other subject uses §10's first-use line. Its error state is `We couldn’t load the history` · `Try again`.
9. **The change log's area filter takes a single value in the address**, sent to the read as a one-item array. The export query refuses `subjectType` without `subjectRef`, and the reverse.

## Issues

- **Mobile runs.** The performance spec ran on the desktop project only, as every verify does. No E2E journey for the two pages ran here; 22-25 proves the flows.
- **`ChangeHistorySheet` is not yet placed on any page.** 22-20 and the reference record pages will place it.
