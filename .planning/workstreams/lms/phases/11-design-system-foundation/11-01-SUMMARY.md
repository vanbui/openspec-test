---
phase: 11-design-system-foundation
plan: 11-01
status: complete
completed: 2026-11-25
commit: 981e27c2
requirements: [UIX-04, UIX-05, UIX-06, UIX-07]
---

# 11-01 Summary — Shared components

**Delivered**
- Primitives in `apps/lms/src/components/ui`: `Label`, `Input`, `Textarea`, `NativeSelect`, `Select`, `RadioGroup` and `Checkbox`, on the installed `radix-ui@1.6.7` (no new dependency; P11-01). The control box uses `--lms-control-height` and turns its border destructive on `aria-invalid`.
- `Field` (`src/components/form/field.tsx`): label, optional suffix, hint, then error in `aria-describedby`, plus `aria-invalid` and an announced error on request. Groups render as a `fieldset` with a `legend`.
- `PageHeader` (`src/components/page/page-header.tsx`): the one h1 owner. It takes a breadcrumb or back link, a lead, actions, a heading id, a focus `tabIndex` and a heading ref.
- `DescriptionList` (`src/components/page/description-list.tsx`) hides empty and "unavailable" values.
- The StatePanel family gains `EmptyState`, `ExpiredState`, `UnavailableSection` and `LoadingState`. `StatePanel`'s `title` renders through `PageHeader`, and its loading copy ends in "…". The existing exports keep their signatures.
- Component CSS goes in a new `@layer components` block in `globals.css`, using semantic tokens and aliases only.

**Validation (targeted)**
- `pnpm --dir apps/lms typecheck`: pass. `pnpm --dir apps/lms lint`: pass, 0 violations, CSRM unchanged.
- `vitest run src/components src/features/shell`: 6 files, 42 tests pass, including the existing state-panel and content-recovery tests.
- `vitest run src/features/classes src/features/dashboard src/features/profile`: 115 tests pass.
