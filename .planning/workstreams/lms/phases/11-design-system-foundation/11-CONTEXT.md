# Phase 11: Design-system foundation — Context

**Gathered:** 2026-11-25 (single-session discuss; no operator question was needed)
**Status:** Ready for planning
**Design contract:** `11-UI-SPEC.md` (approved 2026-11-25)

## Phase boundary

Every LMS route is built from one set of shared page, typography, form and state components, and a lint guard stops the design contract from drifting. Requirements UIX-04, UIX-05, UIX-06, UIX-07 and UIX-17. `apps/lms` only, plus an additive guard rule scoped to `apps/lms` files. No backend, contract, grant or authorisation change. No layout redesign: the marking workspace layout is Phase 12, lists and tables are Phase 13, breadcrumbs everywhere and the copy pass are Phase 14.

## Measured surface (2026-11-25, `apps/lms/src`, excluding tests)

- 25 files render an `<h1>` directly.
- 6 files use `font-semibold` or `font-bold`; 5 use raw Tailwind text sizes; 0 use arbitrary px utilities. `globals.css` has three literal px font sizes (`.lms-sign-in-note` 12px, `.lms-enrol-note` and `.lms-enrol-error` 14px).
- 9 files render native form controls: sign-in development chooser, announcement refresh, enrolment form, marking queue, marking workspace, PDF viewer, practice session, progress filters, writing editor.
- 42 files render a `role="alert"` or `role="status"` element.

## Decisions

- **P11-01 Primitives.** Label, Input, Textarea, NativeSelect, Select, RadioGroup and Checkbox are written as shadcn new-york source in `src/components/ui`, on the installed `radix-ui@1.6.7`. No new dependency and no CLI download (the CLI is not installed locally).
- **P11-02 Native select stays for filters.** The marking class filter, progress filters and any list longer than eight options use `NativeSelect`. Radix `Select` is for short in-form choices.
- **P11-03 Composed components.** `PageHeader` and `DescriptionList` live in `src/components/page/`, `Field` in `src/components/form/`. The StatePanel family stays in `src/features/shell/state-panel.tsx` and gains `EmptyState`, `ExpiredState`, `UnavailableSection` and `LoadingState`. The existing exports keep their behaviour and signatures, so the Phase 10 recovery tests stay valid.
- **P11-04 One h1 owner.** Inside the application only `PageHeader` renders an h1. `PublicFrame` pages pass their title through `PageHeader`. `StatePanel`'s `title` prop renders through `PageHeader`.
- **P11-05 No layout change.** Migration swaps markup for components and keeps each route's content, order, destinations and behaviour. The marking workspace keeps its layout (Phase 12 splits it first, C-09). The raw `<a href="/marking">` stays, with a comment (C-12).
- **P11-06 Copy normalisation only where the contract names it.** Loading "Loading {thing}…", no trailing full stop on headings, "unavailable" values hidden in `DescriptionList`. Wider copy is Phase 14.
- **P11-07 Guard last and lms-scoped.** The new weight, size, px, h1-owner and state-owner checks apply to `apps/lms/src` paths only. Each check has a fixture test that fails on a sample violation. CSRM's lint output must be byte-identical before and after.
- **P11-08 Validation is targeted.** LMS typecheck and lint in full; Vitest related to the changed files; the Playwright specs that drive the touched routes, in both themes, at 375/768/1440 with axe. No backend or CSRM suites run, because neither package changes. CSRM lint runs once to show its result is unchanged, because the guard script is shared.

## Canonical references

- `.planning/workstreams/lms/phases/11-design-system-foundation/11-UI-SPEC.md`
- `.planning/workstreams/lms/audits/2026-11-25-ui-review/CODE-AUDIT.md` (C-01 to C-16) and `UI-REVIEW.md` (UX-03, UX-04, UX-08, UX-09, UX-14)
- `.planning/workstreams/lms/phases/10-role-correct-journeys-and-error-recovery/10-UI-SPEC.md` (PublicFrame, recovery hierarchy, P10-07, P10-14)
- Phase 5 typography contract: `phases/05-apps-lms-shell/05-UI-SPEC.md`
- `scripts/lms/check-semantic-styles.mjs`, `packages/eslint-config/semantic-styles.mjs`
- `apps/lms/e2e/route-inventory.ts`

## Deferred

- Table, Badge and `ScrollableTable` (Phase 13, UIX-11).
- Breadcrumbs on every detail route (Phase 14, UIX-13); this phase only provides the slot.
- The voice guide and full copy pass (Phase 14, UIX-15).
