---
phase: 11-design-system-foundation
plan: 11-05
status: complete
completed: 2026-11-26
commits: [2a99f425]
requirements: [UIX-17]
---

# 11-05 Summary — Guard and phase checks

**Guard** (`packages/eslint-config/semantic-styles.mjs`, run by `scripts/lms/check-semantic-styles.mjs` from both apps' `lint`). Six checks, applied only to paths under `apps/lms/src/`:

| Rule | Fails on |
|---|---|
| `lms-font-weight` | `font-semibold`, `font-bold`, `font-extrabold`, `font-black`, `font-[…]`; CSS `font-weight` of `bold`, `bolder` or 600+ |
| `lms-text-size` | `text-xs` … `text-9xl` and `text-[…]` (variants included) |
| `lms-arbitrary-px` | any `*-[NNpx]` utility; the allowlist (`lmsPxAllowlist`) is empty because no LMS file uses one |
| `lms-css-font-size`, `lms-css-font-weight` | a CSS `font-size` or `font-weight` that is not a `var(--…)` (custom-property definitions are not declarations of those properties, so the alias definitions pass) |
| `lms-h1-owner` | an `h1` element outside `components/page/page-header.tsx` and `components/shell/public-frame.tsx` |
| `lms-state-owner` | a `role` of `alert` or `status` (literal or folded expression) outside `features/shell/states.tsx`, `features/shell/state-panel.tsx`, `components/form/field.tsx`, `components/ui/*`, and two named exceptions with reasons |

The colour-literal checks are unchanged and still cover both apps. To start green, the 11 literal CSS weights moved onto `--lms-weight-regular` and `--lms-weight-medium` (`8a54df84`).

**Fixture tests** (`packages/eslint-config/semantic-styles.test.mjs`): 11 samples, one per rule variant, each fails with its rule name and line; a clean sample with every named owner passes; the same violations in CSRM files pass. The file runs 66 tests, all passing.

**CSRM lint unchanged:** `pnpm --dir apps/csrm lint` stdout and stderr captured before and after the guard change are byte-identical (exit 0, 645 CSRM files, 0 violations).

**LMS lint:** `pnpm --dir apps/lms lint` passes with 0 violations at every commit after the guard.

**Phase checks:** `11-VERIFICATION.md`.
