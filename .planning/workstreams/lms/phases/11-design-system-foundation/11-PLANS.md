# Phase 11: Plan set

Five plans, run in sequence (each wave depends on the one before). Each plan's verification is targeted (`SingleAgentPrompt.md`, "Validation scope"; P11-08). `<start>` is the commit before the plan's first commit.

| Plan | Requirement | Delivers | Depends on |
|---|---|---|---|
| 11-01 | UIX-04/05/06/07 (components) | Primitives, Field, PageHeader, DescriptionList, StatePanel family additions, unit tests | — |
| 11-02 | UIX-04, UIX-05 | Every h1 through PageHeader; weights, sizes and CSS px removed; DescriptionList adopted | 11-01 |
| 11-03 | UIX-06 | The nine control files on Field and the primitives | 11-01 |
| 11-04 | UIX-07 | Every state through the StatePanel family; copy normalised | 11-02 |
| 11-05 | UIX-17 | The lms-scoped guard with fixture tests; phase E2E, axe and screenshots | 11-02..11-04 |

## 11-01 — Shared components

**Files:** `apps/lms/src/components/ui/{label,input,textarea,native-select,select,radio-group,checkbox}.tsx`, `src/components/form/field.tsx`, `src/components/page/{page-header,description-list}.tsx`, `src/features/shell/state-panel.tsx`, matching `*.test.tsx`, `src/app/globals.css` (`.lms-lead`, control classes only if a utility cannot express them).

**Tasks:**
1. Write the seven primitives to the UI-SPEC "New primitives" table, importing from `radix-ui`.
2. Write `Field` (ids, `aria-describedby` hint-then-error, `aria-invalid`, `fieldset`/`legend` for groups), `PageHeader` and `DescriptionList`.
3. Add `EmptyState`, `ExpiredState`, `UnavailableSection` and `LoadingState`; route `StatePanel`'s `title` through `PageHeader`; normalise the loading-message map to "Loading {thing}…".

**Verify:** `pnpm --dir apps/lms typecheck`; `pnpm --dir apps/lms lint`; `pnpm --dir apps/lms exec vitest run src/components src/features/shell`.
**Done when:** each new component has a passing unit test for its accessibility contract, and the existing state-panel tests pass unchanged apart from the loading-copy strings.

## 11-02 — PageHeader and typography

**Files:** the 25 files that render an h1, the 6 weight files, the 5 size files, `globals.css`.

**Tasks:**
1. Replace each h1 block with `PageHeader`, moving the lead, actions and back link into its props.
2. Replace `font-semibold`/`font-bold` with `font-medium`, and raw sizes with `lms-section-title`/`lms-metadata`; marking h2/h3 move onto `lms-section-title`.
3. Move `.lms-sign-in-note`, `.lms-enrol-note` and `.lms-enrol-error` onto `--lms-metadata-size` and `--lms-compact-leading`; adopt `DescriptionList` where label/value pairs are hand-rolled (`.lms-definition-list` users).

**Verify:** typecheck, lint, `vitest related --run` on the changed files, and `grep -rn "<h1" apps/lms/src --include=*.tsx` lists only `page-header.tsx` (and tests).

## 11-03 — Forms on Field

**Files:** the nine control files named in `11-CONTEXT.md`.

**Tasks:** migrate each control onto `Field` and the matching primitive (NativeSelect for the marking and progress filters, RadioGroup for practice options and the marking rubric, Textarea for feedback and recovery). Keep every handler, name and value, and the autosave and leave-guard behaviour.

**Verify:** typecheck, lint, `vitest related --run` on the changed files, then the E2E specs that drive those forms: `enrol`, `writing`, `states`, `tutor-tests`, `exam-link`, plus the marking and practice specs found by `grep -l` on the route paths, in both themes with `--project desktop` and the mobile project for one theme.

## 11-04 — StatePanel family everywhere

**Files:** the files with ad-hoc `role="alert"`/`role="status"` states (42 at the start; C-10 lists marking counts, marking parse failure, practice, progress, test, announcement and video "unavailable" sections).

**Tasks:** route each state through the family export the UI-SPEC table names; remove duplicate actions; keep Retry only for transient failures (P10-07).

**Verify:** typecheck, lint, `vitest related --run`, and the E2E specs `states`, `content-recovery`, `public-frame`, `exam-link`, `accessibility`, `student-accessibility`, in both themes.

## 11-05 — Guard and phase checks

**Files:** `packages/eslint-config/semantic-styles.mjs`, `scripts/lms/check-semantic-styles.mjs`, a fixture test beside them.

**Tasks:**
1. Add the six UI-SPEC "Guard" checks, scoped to `apps/lms/src`, with an allowlist that names each inherited geometry exception and its reason.
2. Add fixture tests proving each check fails on a sample and passes on clean input.
3. Capture CSRM lint output before and after, and prove they are identical.
4. Run the phase union once at the final commit: LMS unit suite related to the phase's changes, the E2E specs selected in 11-02..11-04 plus `route-inventory` axe runs at 375/768/1440 in both themes, and the before/after screenshots named in the UI-SPEC.

**Verify:** `pnpm --dir apps/lms lint` passes; each fixture fails as intended; `pnpm --dir apps/csrm lint` output unchanged; the E2E selection green; evidence in `11-VERIFICATION.md`.
