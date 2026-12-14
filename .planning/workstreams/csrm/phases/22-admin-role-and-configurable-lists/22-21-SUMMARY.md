---
phase: 22-admin-role-and-configurable-lists
plan: 21
subsystem: web
status: complete
tags: [nextjs, lists, divisions, business-units, optimistic-ui, undo, playwright]

requires:
  - phase: 22-10
    provides: "the nine list operations under function.configuration.request_lists_api, RequestListDivision and RequestListBusinessUnit, LIST_LABEL_IN_USE with details.usedOn and LIST_LABEL_TAKEN"
  - phase: 22-18
    provides: "configuration:manage, the Divisions and units navigation item"
  - phase: 22-20
    provides: "the configuration permission state and copy constants (DIVISIONS_HEADING, DIVISIONS_DESCRIPTION), the Admin KEY_ROUTES form"
provides:
  - "/app/admin/divisions: Divisions and business units, gated by configuration:manage before any read"
  - "features/lists: lists-service (nine typed calls), lists-schema (closed parsers, server-only), lists-actions (eight Server Actions), lists-domain (zod-free), ListEditor (X-76, X-77)"
  - "listRefusal (family AA2's list rows) in refusal-copy.ts; the transport's usedOn beside a 409 LIST_LABEL_IN_USE"
  - "the shared status mapping's referenceEntry family: Retired (neutral, Archive), for 22-22's Risk Types too"
  - "the /app/admin/divisions key route, measured as the Admin"
affects: [22-22, 22-25, 22-29]

actuals:
  tasks: 3
  commits: 7

tech-stack:
  added: []
  patterns:
    - "Moves, retirements and reinstatements apply at once from a ref-held list and roll back whole on a refusal, with a danger toast and Try again"
    - "Adds and renames wait for the server in the In-place edit form; a refusal keeps the typed name"
    - "Focus is restored by element id after each render, so a control that gives way to its form or moves in the list still gets focus back"

key-files:
  created:
    - apps/csrm/app/(app)/app/admin/divisions/page.tsx
    - apps/csrm/app/(app)/app/admin/divisions/loading.tsx
    - apps/csrm/src/features/lists/lists-domain.ts
    - apps/csrm/src/features/lists/lists-schema.ts
    - apps/csrm/src/features/lists/lists-service.ts
    - apps/csrm/src/features/lists/lists-actions.ts
    - apps/csrm/src/features/lists/list-editor.tsx
    - apps/csrm/src/features/lists/lists.test.tsx
  modified:
    - apps/csrm/e2e/performance.spec.ts
    - apps/csrm/src/features/contract-response-parity.test.ts
    - apps/csrm/src/lib/api/refusal-copy.ts
    - apps/csrm/src/lib/api/transport/server-client.ts
    - apps/csrm/src/components/csrm/status-badge.tsx
    - apps/csrm/src/components/csrm/status-badge.test.tsx
    - apps/csrm/src/lib/performance/interface-copy-guard.test.ts
    - apps/csrm/src/lib/performance/zod-client-boundary.test.ts
    - docs/references/served-operations.json

key-decisions:
  - "The Server Actions answer only what crossed the transport (status, closed reason, usedOn); the editor words it with listRefusal, because only the page knows the names AA2's sentences use"
  - "Adds and renames wait for the server, so AA2's field and blocked refusals show in the form with the input kept"
  - "Retired gets its own family in the shared status mapping (referenceEntry), as X-77 asks"

requirements-completed: [ADMIN-07]

completed: 2026-12-12
---

# Phase 22 Plan 21: Divisions and business units Summary

**The Admin keeps the division and business unit lists on `/app/admin/divisions` (D-19, D-24, D-25; X-76, X-77; 22-UI-SPEC §7, §12 AA2).**

- **Who can see it.** The page checks `configuration:manage` before any read. Anyone without it, and any Strapi 403, sees §2's "You don’t have permission to change configuration". A failed read shows `We couldn’t load the divisions` with `Try again`. The title is `Divisions and business units | IdamBox CSRM`, and `loading.tsx` draws two card skeletons of three rows.
- **The page (§7.1).**
  - The header has `Add division`, with §7.1's caption under the description.
  - `Show` offers `Active ({n})` · `Retired ({n})` and is kept in the address as `?show=retired`.
  - Each active division is a card in list order. It shows its name (h2), `Used on {n} {request|requests}`, `Move {name} up` and `Move {name} down` (absent at the ends), `Rename` (only while unused), `Retire`, its units as rows with the same parts, and `Add business unit`.
  - The retired view groups retired divisions and retired units under their division's name, each with the `Retired` badge and `Reinstate`.
- **The acts (§7.2).**
  - **Add and rename.** These use the In-place edit form (X-5) with §7.2's labels and hint. `Ctrl`/`⌘` `Enter` saves, `Escape` cancels and returns focus to the control that opened the form, and the leave warning guards typed input. Saving focuses the entry and shows `Added “{name}”.` or `Renamed to “{name}”.`.
  - **Move.** A move applies at once and keeps focus on the moved control. It announces `{name} moved to position {p} of {n}.` in a polite status region. A refusal rolls the move back with `We couldn’t move “{name}”. It’s back where it was.` and `Try again`.
  - **Retire and reinstate.** These apply at once with §7.2's toasts and `Undo`, which calls the inverse act. A division takes its active units with it, and reinstating it brings back only those units (orchestrator amendment 1).
- **AA2 (§12).**
  - `LIST_LABEL_IN_USE` shows `“{name}” is used on {n} {request|requests}, so it can’t be renamed. Retire it and add the new name.` with `Refresh page`. `{n}` is Strapi's `details.usedOn`, which the transport now keeps beside that reason only.
  - `LIST_LABEL_TAKEN` is a field error: `“{name}” is already a division.` or `“{name}” is already a business unit in {division}.`.
  - A 403 shows AA1's `CSRM’s configuration is maintained by the Admin.`.
  - Anything else shows `We couldn’t save that. Your input is kept. Try again.`.
  - The typed name is always kept.

## Task Commits

1. Task 1:
   - `558e91022` test(22-21): measure the divisions page as the Admin (the KEY_ROUTES entry alone)
   - `05764e3b6` test(22-21): pin the divisions page and its first add
   - `526b276ba` feat(22-21): let the Admin keep the division and business unit lists
2. Task 2:
   - `9acdbd261` test(22-21): pin list moves, renames, retirement and reinstatement
   - `8e3fa5c8f` feat(22-21): reorder, rename, retire and reinstate list entries with Undo
3. Task 3:
   - `9c6a93daa` test(22-21): expect family AA2's list refusals
   - `2832bf6c8` feat(22-21): explain list refusals in family AA2

Each RED commit failed as intended before its GREEN:

| RED commit | Failed |
| --- | --- |
| Task 1 | The missing modules (both files) |
| Task 2 | 9 of 21 |
| Task 3 | 5 of 27 |

## Verification

| Run | Result | Counts |
| --- | --- | --- |
| `served-operations:write` (before `526b276ba`) | EXIT=0, SERVED_OPERATIONS_WRITTEN | Nine `webCallers` for `src/features/lists/lists-service.ts`; `lms` unchanged |
| Task 1 verify (`526b276ba`): Vitest (lists, parity), typecheck, style (0 violations), lint, the greps, budgets, `grading:build`, backend test tsc, served-operations integration, the performance spec, 28 routes, clean tree | EXIT=0 | Vitest 403/403; served-operations 16/16; Playwright 35/35; 28 ROUTE_BYTES within limits |
| Task 2 verify (`8e3fa5c8f`) | EXIT=0 | Vitest 21/21 |
| E-1 "before" (`8e3fa5c8f`, the performance spec only) | EXIT=0 | Playwright 35/35 |
| Form 17 (`lms-fixed-inputs`, `e2e-helpers` from `PHASE_22_GATE`'s copy), before `2832bf6c8` | EXIT=0 | |
| Full web suite (`2832bf6c8`) | EXIT=0 | 376 files, 10,882 tests, 0 failed |
| Task 3 verify (`2832bf6c8`): Vitest (lists, `src/lib/api`), typecheck, style, lint, the greps, budgets, form 17, the performance spec, 28 routes, clean tree | EXIT=0 | Vitest 999/999 (9 files); Playwright 35/35; 28 ROUTE_BYTES within limits |

No Strapi source, specification, content type, LMS-owned file, e2e helper or gate file changed. `PHASE_22_GATE` did not move.

## Route bytes (E-1, form 14)

| Route, actor | Task 1 verify | E-1 before Task 3's GREEN (`8e3fa5c8f`) | Task 3 verify (after) |
| --- | --- | --- | --- |
| `/app`, Requestor, Security Analyst and Admin | 240,819 | 240,817 | 240,818 (+1) |
| `/app/risks`, Security Analyst | 286,751 | 286,774 | 286,775 |
| `/app/admin/divisions`, Admin | 237,706 | 246,915 | 254,095 |

- **Within limits.** All 28 routes are within their limits, with no `HEADROOM_FAIL` or `FLOOR_STOP`. The largest is `/app/review/assessments/{documentId}` at 414,708 (limit 460,000). No budget or override changed.
- **The divisions page's +9,209 in Task 2** is the `Show` control (Radix radio group), the shared status badge mapping and Sonner's error toast.
- **The divisions page's +7,180 in Task 3** is `refusal-copy.ts`, which the editor now imports. It is not in this route's shared first-load chunks, so the route carries it.
- **`/app`.** It moved by one byte. The new AA2 rows do not reach it.

## Changed tests and why (D-27)

- **`contract-response-parity.test.ts`** (`05764e3b6`). The lists service joins the parser inventory and the sorted module list.
- **`interface-copy-guard.test.ts`** (`526b276ba`). `guardedDirectories` gains `src/features/lists`.
- **`zod-client-boundary.test.ts`** (`526b276ba`). `/app/admin/divisions` joins `routesWithoutClientValidation`.
- **`status-badge.test.tsx`** (`8e3fa5c8f`). The `referenceEntry` family's row and vocabulary are added, and the two family-size counts go from 53 to 54.
- **`performance.spec.ts`.** One `KEY_ROUTES` entry at the default budget with no override. It is populated by the first heading in the `Divisions` list, or by `No divisions yet`.

## Deviations from Plan

1. ⚑ **Files outside the plan's list:**
   - `lists-domain.ts`, the zod-free domain the island imports;
   - `server-client.ts`, for `usedOn` beside a 409 `LIST_LABEL_IN_USE`, as 22-20 added `problems` and `current`;
   - `status-badge.tsx` and its test, for X-77's `Retired` in the one shared mapping;
   - `interface-copy-guard.test.ts` and `zod-client-boundary.test.ts`, as 22-19 and 22-20 did.
2. ⚑ **The actions' result shape.** The actions return `{ ok: true, data }` or `{ ok: false, status?, reason?, usedOn? }`, not the administration actions' `formError`/`fieldErrors`. AA2's sentences name the typed name, the entry's current name and the unit's division, and only the page holds those. `listRefusal` lives in `refusal-copy.ts` as the plan says, and the editor calls it.
3. ⚑ **Rename waits for the server.** §13's G-4 row lists rename among the acts that apply at once. §7.2 and X-5 make it an in-place form whose refusals (in use, duplicate) are worded at the field with the input kept, and an optimistic close would lose that input. Move, retire and reinstate are optimistic.
4. ⚑ **E-1's "before" was measured at `8e3fa5c8f`, Task 2's GREEN, before Task 3's RED.** The RED commit cannot build, because `next build` type-checks test files (22-19's deviation 5). Task 1's verify was not reused, because Task 2 changed the shared `status-badge.tsx`.
5. ⚑ **The counts behind `Show`.**
   - `Active ({n})` counts active divisions and their active units.
   - `Retired ({n})` counts retired divisions and every retired unit.

   An active unit under a retired division, which the UI never creates, shows in neither view.
6. ⚑ **Move focus at the ends.** A move that brings an entry to an end removes the control that moved it, so focus goes to the entry's other move control (`Move {name} down` after moving to the top). The NVDA backstop should confirm this reads well.
7. ⚑ **Focus after retire or reinstate** goes, in order of preference, to:
   1. the next entry's name, or its `Reinstate` in the retired view;
   2. the entry before it;
   3. the division's `Add business unit`, for a unit;
   4. the page's `Add division`.
8. **`Add division` in the retired view** switches to `Active` and opens the form there.
9. ⚑ **Copy the UI-SPEC does not give:**
   - **The field errors:** `Enter a name.` and `Keep the name to 100 characters or fewer.`
   - **The leave warning:**
     - title `Leave Divisions and business units without saving?`;
     - description `The name you typed isn’t saved. If you leave now, it’ll be lost.`;
     - `Keep editing`, `Leave page` and `Leaving page…` (22-20's words).
   - **A failed retire or reinstate:** `We couldn’t retire “{name}”. It’s back where it was.` and `We couldn’t reinstate “{name}”. It’s back where it was.`, each with `Try again`. These are modelled on §7.2's move line.
   - **`LIST_LABEL_IN_USE` without a served count:** `“{name}” is used on requests, so …`.
   - **Accessible names.** `Rename {name}`, `Retire {name}` and `Reinstate {name}` keep the visible word first. The lists are named `Divisions`, `Business units in {division}`, `Retired entries` and `Retired business units in {division}`.

## Issues

- **Mobile runs.** The performance spec ran on the desktop project only, as every verify does. No E2E journey for the divisions page ran here; 22-25 proves the flows. The phone layout (stacked rows, `max-md:size-11` move buttons) is proven in Vitest by class only.
- **The NVDA backstop** (a move announces its new position once and keeps focus) is unverified, as planned.
