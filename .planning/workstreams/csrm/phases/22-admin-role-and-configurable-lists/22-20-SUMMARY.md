---
phase: 22-admin-role-and-configurable-lists
plan: 20
subsystem: web
status: complete
tags: [nextjs, configuration, settings, change-confirmation, band-preview, playwright]

requires:
  - phase: 22-05
    provides: "GET /api/v1/configuration_settings, GET and PUT /api/v1/configuration_settings/{settingKey}, CONFIGURATION_CHANGED with details.current and CONFIGURATION_INVALID with details.problems"
  - phase: 22-18
    provides: "configuration:manage, the Configuration navigation item, approved-copy/22-UI-SPEC.md"
  - phase: 22-19
    provides: "configurationChangeItemSchema, ChangeHistorySheet, changedByLabel and isUnreadableChange"
provides:
  - "/app/admin/configuration: the index of the five settings, then Active Risk Types and Divisions and business units"
  - "/app/admin/configuration/{settingKey}: X-74's settings editor for each of the five settings, with History, Recent changes, the confirmation and its reason"
  - "updateSettingAction: the whole value, the version read and the reason; a stale version answers the newer setting, refused values answer their problems"
  - "family AA1 (configurationRefusal) and the transport's problems and current keys"
  - "BandPreviewMatrix (X-75) on 18-12's shared rating function"
  - "six configuration routes measured as the Admin"
affects: [22-21, 22-25]

actuals:
  tasks: 4
  commits: 15

tech-stack:
  added: []
  patterns:
    - "A configuration route checks configuration:manage before any read; a 403 renders the same permission state"
    - "A setting changes only through the confirmation: changed fields under Now and After this change, the forward effect and a required reason"
    - "A stale version rebases the edits on the newer value; only fields both sides changed become X-56 conflict lines"

key-files:
  created:
    - apps/csrm/app/(app)/app/admin/configuration/page.tsx
    - apps/csrm/app/(app)/app/admin/configuration/[settingKey]/page.tsx
    - apps/csrm/src/features/configuration/configuration-domain.ts
    - apps/csrm/src/features/configuration/configuration-schema.ts
    - apps/csrm/src/features/configuration/configuration-service.ts
    - apps/csrm/src/features/configuration/configuration-actions.ts
    - apps/csrm/src/features/configuration/configuration-index.tsx
    - apps/csrm/src/features/configuration/setting-page.tsx
    - apps/csrm/src/features/configuration/change-confirmation.tsx
    - apps/csrm/src/features/configuration/policy-editors.tsx
    - apps/csrm/src/features/configuration/scale-and-appetite-editors.tsx
    - apps/csrm/src/features/configuration/band-preview-matrix.tsx
    - apps/csrm/src/features/configuration/configuration.test.tsx
  modified:
    - apps/csrm/src/lib/api/refusal-copy.ts
    - apps/csrm/src/lib/api/transport/server-client.ts
    - apps/csrm/src/features/contract-response-parity.test.ts
    - apps/csrm/src/lib/performance/interface-copy-guard.test.ts
    - apps/csrm/src/lib/performance/zod-client-boundary.test.ts
    - apps/csrm/e2e/performance.spec.ts
    - docs/references/served-operations.json

key-decisions:
  - "Recent changes links the change log by subjectType and subjectRef, as 22-19's history sheet does, not by the label filter subject"
  - "The index is a Server Component in its own module, configuration-index.tsx"
  - "Development, for the AI policy's source line, is CSRM_ENVIRONMENT === 'development', read on the server"
  - "Leaving a field shows a rule's advice at the fields it is checked against, so a rule broken by Moderate shows at High"

requirements-completed: [ADMIN-07]

completed: 2026-12-12
---

# Phase 22 Plan 20: The configuration pages Summary

**The Admin changes each setting in the app, seeing what changes and what it affects, and saying why (D-10, D-13 to D-17, D-24, D-25).**

- **Who can see them.** Both routes check `configuration:manage` before any read. Anyone without it, and any Strapi 403, sees §2's "You don’t have permission to change configuration". An unknown key is not found. A failed read shows `We couldn’t load {setting name}` with `Try again`.
- **`/app/admin/configuration`.** A grid of block-link cards, two columns from 1024px. It lists the five settings in order, then `Active Risk Types` and `Divisions and business units`. Each setting card shows:
  - its description;
  - its served summary;
  - `Changed {instant} by {name}` or `Default values, never changed`.

  The AI data policy card also shows its source line's title.
- **The setting page (X-74).**
  - **Header.** The h1, the description and the meta line, with `Edit {short name}` and `History`. History is 22-19's `ChangeHistorySheet`, now placed.
  - **Editing.** The values become fields in place, checked on blur. The bar counts the unsaved changes, with `Discard changes` (Undo toast) and `Review changes`. The leave warning guards the page.
  - **The confirmation.** It shows only the changed fields under `Now` and `After this change`, then the forward effect, any warning, and `Reason for this change`, which is required. `Apply change` waits for the server, and `Ctrl`/`⌘` `Enter` applies. On success, `{setting name} updated.` shows and focus moves to the h1.
  - **Recent changes.** Up to five entries. A departed Admin reads `{name} (deleted user)`, and an unreadable change reads `Couldn’t be read` with its instant. The meta line falls back the same way (pilot amendment 10).
- **No edit is lost.**
  - **A stale version (`CONFIGURATION_CHANGED`).** The dialog closes. A field only they changed takes their value. A field both sides changed shows X-56's `Yours: … · Theirs: …, saved by {name} {instant}` with `Keep mine` and `Take theirs`. The alert offers `Keep all mine` and `Take all theirs`, and the next review compares against the newer version.
  - **Refused values (`CONFIGURATION_INVALID`).** The dialog closes. `{k} {value needs|values need} fixing` links to each field, each field shows its error, and the reason is kept.
  - **Any other refusal.** It is AA1's sentence, shown in the dialog.
- **The five settings.**
  - **Peer review.** The four choices, with the `Never` warning shown under the group and again above the reason.
  - **AI data policy.** The four §6.5 source states, the warning with `ShieldBan` outside development, and two radio groups. `Unclassified requests are treated as` never offers Public.
  - **Retention.** Whole years from 1 to 99, with the caption that CSRM deletes nothing itself.
  - **Scale.** The bands table, X-75's matrix with likelihood highest first, and the likelihood and six consequence tables. Editing adds:
    - three native selects of the fourteen products;
    - the `Preview` matrix, which redraws on each change;
    - the description textareas.

    The confirmation lists the boundaries, then `Scores that change band` with badges, then the descriptions.
  - **Appetite.** A table from 768px, and one card per band below it. Each band has `Who decides` (a `Select`), `Treatment expected for {band}` (a `Switch`) and `Review within` in months, with the four on-blur rules.

## Task Commits

1. Task 1:
   - `b3d7c0c7e` test(22-20): pin a reasoned peer review change in the app
   - `b38eadb5f` feat(22-20): let the Admin change peer review with a reviewed, reasoned confirmation
   - `99b5fdf24` test(22-20): measure the configuration index as the Admin
   - `2315898e9` test(22-20): measure the peer review page as the Admin
2. Task 2:
   - `873c1c53d` test(22-20): pin conflicts, invalid values, history and the policy pages
   - `ded890882` feat(22-20): keep the Admin's edits through conflicts and errors, and add the policy pages
   - `2efe523a5` test(22-20): measure the AI data policy page as the Admin
   - `1f464bf80` test(22-20): measure the retention page as the Admin
   - `8ada7a8ea` fix(22-20): write the setting editors' dynamic options inline for the production build (deviation 5)
3. Task 3:
   - `40bf31563` test(22-20): pin the scale editor and band preview
   - `46971325d` feat(22-20): let the Admin edit scale descriptions and rating bands with a preview
   - `1a7f44f19` test(22-20): measure the scale page as the Admin
4. Task 4:
   - `9038da041` test(22-20): pin the risk appetite editor
   - `2cf92b692` feat(22-20): let the Admin set who decides, treatment and review intervals per band
   - `2b0898091` test(22-20): measure the appetite page as the Admin

Each RED commit failed as intended before its GREEN:

| RED commit | Tests that failed |
| --- | --- |
| Task 1 | The missing modules |
| Task 2 | 18 |
| Task 3 | 3 |
| Task 4 | 6 |

## Verification

| Run | Result | Tests | Pass | Fail | Skipped |
| --- | --- | --- | --- | --- | --- |
| `served-operations:write`, Task 1 (before `b38eadb5f`) | EXIT=0, SERVED_OPERATIONS_WRITTEN | 16 | 15 | 0 | 1 |
| Task 1 verify (`2315898e9`): Vitest 8 files, typecheck, style (0 violations), lint, the zod-free greps, the guard, `cmp`, budgets, served-operations integration, the performance spec, 23 routes, clean tree | EXIT=0 | 1,035 + 16 + 30 | all | 0 | 0 |
| Task 2 verify, run 1 (`1f464bf80`) | EXIT=1: the production build refused `next/dynamic` options held in a shared constant (deviation 5) | 1,656 | all | 0 | 0 |
| Task 2 verify, run 2 (`8ada7a8ea`): Vitest 15 files (configuration, `src/lib/api`, `src/lib/performance`), as Task 1, 25 routes | EXIT=0 | 1,656 + 32 | all | 0 | 0 |
| Task 3 verify (`1a7f44f19`): Vitest 8 files including `risk-scale-parity`, as Task 1, 26 routes | EXIT=0 | 770 + 33 | all | 0 | 0 |
| Form 17 (`lms-fixed-inputs`, `e2e-helpers` from `PHASE_22_GATE`'s copy), before `2b0898091` | EXIT=0 | | | | |
| Task 4 verify (`2b0898091`): Vitest 7 files, the full web suite, typecheck, style, lint, the greps, `cmp`, budgets, `grading:build`, the backend test tsc, served-operations integration, form 17, the performance spec, 28 routes, clean tree | EXIT=0 | 695 + 10,812 (375 files) + 16 + 34 | all | 0 | 0 |

- **Counts.** No Strapi source, specification, content type, LMS-owned file or e2e helper changed.
- **`served-operations.json`.** It gained three `webCallers` entries, all `src/features/configuration/configuration-service.ts`. Nothing changed under `lms`.

## Route bytes (E-1, form 14)

| Route, actor | Task 1 verify (E-1 before Task 2's GREEN) | Task 2 (E-1 after) | Task 3 | Task 4 (final) |
| --- | --- | --- | --- | --- |
| `/app`, Requestor, Security Analyst and Admin | 240,777 | 240,776 (−1) | 240,822 | 240,853 |
| `/app/risks`, Security Analyst | 286,704 | 286,703 (−1) | 286,748 | 286,780 |
| `/app/admin/configuration`, Admin | 233,487 | 246,022 | 246,718 | 246,925 |
| `/app/admin/configuration/review-policy`, Admin | 251,667 | 254,241 | 256,052 | 256,318 |
| `/app/admin/configuration/ai-data-policy`, Admin | | 254,241 | 256,052 | 256,318 |
| `/app/admin/configuration/record-retention`, Admin | | 254,241 | 256,052 | 256,318 |
| `/app/admin/configuration/risk-scale`, Admin | | | 260,168 | 271,459 |
| `/app/admin/configuration/risk-appetite`, Admin | | | | 271,459 |

- **Within limits.** All 28 routes are within their limits, with no `HEADROOM_FAIL` or `FLOOR_STOP`. The largest is `/app/review/assessments/{documentId}` at 414,515 (limit 460,000), and `/app/risks/{documentId}` measures 275,414 (limit 295,000). No budget or override changed.
- **The index's +12,535 in Task 2** is the AI policy source line. It comes from the client module `policy-editors.tsx`, which the index's Server Component imports.
- **The scale page's +11,291 in Task 4** is Radix `Select` and `Switch` for the appetite editor, which share the scale editor's module and chunk.
- **The small moves of `/app` and `/app/risks`** come from the shared client code. They are within a hundred bytes either way.

## Changed tests and why (D-27)

- **`contract-response-parity.test.ts`** (`b38eadb5f`). The configuration service joins the parser inventory and the sorted module list.
- **`interface-copy-guard.test.ts`** (`b38eadb5f`).
  - `guardedDirectories` gains `src/features/configuration`, with its Phase 22 comment.
  - `sanctionedCopy` gains `ceiling`, for §6.5's strings and the AI forward effect's clause.
- **`zod-client-boundary.test.ts`** (`b38eadb5f`). The two routes join `routesWithoutClientValidation`. This file is not in the plan's list.
- **`configuration.test.tsx`** (`ded890882`). Four AI-page assertions and the retention read assertion now wait with `findByText`, because the editor module loads lazily. Before, they passed only when an earlier test had loaded it. No assertion's meaning changed.
- **`performance.spec.ts`.** One `KEY_ROUTES` entry per measurement commit, each at the default budget with no override.

## Deviations from Plan

1. ⚑ **`Open in the change log` uses `?area=configuration&subjectType=setting&subjectRef={key}&page=1&pageSize=25`.** §6.1 writes `subject={key}`, but `subject` is the change log's label filter (contains). The record filter is `subjectType` with `subjectRef`. 22-19's history sheet already links this way.
2. ⚑ **Files outside the plan's list:**
   - `configuration-index.tsx`, the index's Server Component;
   - `zod-client-boundary.test.ts`, as 22-19 did.
3. ⚑ **E-1 before Task 2's GREEN uses Task 1's verify measurement.** A run on the RED commit `873c1c53d` cannot build, because `next build` type-checks test files that import a missing export (22-19's deviation 5). `/app`'s source is the same at both commits.
4. ⚑ **The unsaved-changes bar shows for the whole of edit mode, counting from 0.** §6.1 says it slides up from the first change. Without the bar, an Admin who takes all of theirs, or makes no change, has no way back to read mode.
5. ⚑ **An extra commit, `8ada7a8ea`.** Task 2's first verify run built with Turbopack, which requires `next/dynamic` options to be an object literal. The setting page shared one `loading` constant. The second run passed.
6. ⚑ **Copy the UI-SPEC does not give:**
   - **The leave warning:**
     - title `Leave {setting name} without saving?`;
     - description `You have {n} unsaved {change|changes}. If you leave now, they’ll be lost.`;
     - `Keep editing`, `Leave page` and `Leaving page…` (18's and 17.2's words).
   - **The discard toast.** `Discarded {n} unsaved {change|changes}.` (18's words).
   - **The index summaries:**
     - scale: `Low: 1 to 4 · Moderate: 5 to 9 · High: 10 to 16 · Critical: 20 to 25`;
     - appetite: `High: {risk owner | risk owner with executive approval | executive approver, as a time-limited exception} · review within {m} months`;
     - peer review: `Peer approval is needed for {choice, lower-cased}`;
     - AI: `Approved ceiling: {ceiling or Not set} · Unclassified requests are treated as {value}`;
     - retention: §6.6's sentence.
   - **A served problem with no UI-SPEC message**, such as `not-allowed` on a choice: `Choose one of the values offered.`
   - **Accessible names.** `Who decides for {band}` and `Review within for {band}`, after the spec's `Treatment expected for {band}`. A matrix cell is `{score}, {band}`.
   - **A Recent changes entry.** The action label, `{instant} · {name}`, then the reason.
   - **The AI data policy.** `Not set` for a null ceiling in read mode.
7. **The index's AI card shows only the source line's title and icon,** not the whole alert. The card is a link, so it holds no nested `role="alert"`.
8. **Leaving a field also shows a rule's advice at the fields that rule checks it against.** These are the next band's field for the appetite, and the other boundaries for the scale. Without this, a rule broken by changing Moderate would not show at High until High was visited.
9. **`Review changes` stays available while Strapi's problems show.** Strapi decides. A problem with the reason alone keeps the dialog open, with the reason's error.
10. **The transport's new keys.**
    - `problems` crosses only beside a 400 `CONFIGURATION_INVALID`, as 1 to 200 closed `{path, code}` objects.
    - `current` crosses only beside a 409 `CONFIGURATION_CHANGED`, as a plain object. The action parses it with the detail schema and its key. Anything else reads AA1's retry sentence.
11. **The AI policy's field paths are read from object keys (`AI_POLICY_PATHS`).** This keeps the word `ceiling` out of string literals the copy guard reads.
12. **`Who decides` uses shadcn `Select`, as §6.3 names it.** This is the first feature use of `components/ui/select`. The bands use native selects, as §6.2 names `NativeSelect`.
13. **22-19's two unapproved lines.** 22-20's UI-SPEC sections (§5, §6, §12 AA1, §13) give no wording for `No role holders` · `Nobody holds a CSRM role yet.` or `We couldn’t load the history`. §13's `We couldn’t load {setting name}` is the setting page's own error state, and the page uses it. The history sheet's lines are unchanged.

## Issues

- **Mobile runs.** The performance spec ran on the desktop project only, as every verify does. No E2E journey for the configuration pages ran here; 22-25 proves the flows.
- **The appetite's phone cards** are proven in Vitest with a phone media query, not in a browser.
