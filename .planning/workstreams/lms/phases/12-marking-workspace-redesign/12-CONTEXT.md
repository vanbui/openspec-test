# Phase 12: Marking workspace redesign — Context

**Gathered:** 2026-11-26 (single-session discuss; no operator question was needed)
**Status:** Ready for planning
**Design contract:** `12-UI-SPEC.md` (approved 2026-11-26, decisions P12-01 to P12-10)

## Phase boundary

A Tutor marks a writing submission comfortably at 375px and on desktop: a sticky essay column on desktop, one sticky action bar, AI suggestions beside Feedback, a one-line status, and Essay / Marking / AI tabs below 1280px. Requirement UIX-09 (findings UX-05, C-09, C-12). `apps/lms` only. No backend, contract, grant, authorisation or shared-package change, so no contract gap and no backend or CSRM suite. The marking queue (`/marking`) is Phase 13; shell navigation and breadcrumbs elsewhere are Phase 14.

## Measured surface (2026-11-26)

- `apps/lms/src/features/marking/marking-workspace.tsx`: 431 lines, one component holding every effect, the poller, the departure guard, save, compare, reconcile, publish/reset and suggestions. Many lines exceed 220 characters (C-09).
- `feedback-controls.tsx` (90 lines) renders the suggestion panel; `marking-state.ts` and `feedback-state.ts` own the domain rules (`publishReady`, `rubricScore`, `transitionAcknowledged`, `feedbackPolling`, adoption).
- Tests: `marking-workspace.test.tsx` (350 lines) asserts `toBeDisabled()` on Review and publish (lines 145, 151, 170) and selects Save as `form button[type=submit]` (line 181). `e2e/tutor-marking.spec.ts` has 24 tests against the API stand-in; `e2e/tutor-accessibility.spec.ts` covers `/marking/[submissionId]` in `route-inventory.ts`.
- `src/components/ui` has no Tabs. The shadcn CLI is not installed locally (P11-01).

## Decisions

- **P12-11 Plan 1 is a pure split.** Format the file and extract the presentation components named in the UI-SPEC "Component split" table, with the DOM order, ids, labels, handlers, effects and API calls unchanged. `marking-workspace.tsx` stays the stateful coordinator; no controller hook, no effect moves. The four marking unit test files pass unchanged and `tutor-marking.spec.ts` passes unchanged. Layout, labels and `aria-disabled` change only in later plans.
- **P12-12 Tabs written by hand on the installed Radix.** `src/components/ui/tabs.tsx` is shadcn new-york Tabs source written against `radix-ui@1.6.7` (as in P11-01), restyled to semantic tokens, with a unit test for roles, manual activation and the 44px trigger. No new dependency.
- **P12-13 Pure presentation selectors.** The workspace status line and the publish-blocking reason come from pure functions in `marking-state.ts` (or a sibling `marking-presentation.ts`) built on the existing predicates (`publishReady`, `rubricScore`, `markingEditable`), with the UI-SPEC priority table as their unit-test cases. JSX never re-derives readiness.
- **P12-14 Publish stays guarded twice.** Blocked Review and publish is `aria-disabled="true"` (not native `disabled`), described by the visible reason, and its handler returns before opening the dialog; `mutate()` keeps its own re-check. Tests that asserted `toBeDisabled()` change to `aria-disabled` plus "activation opens no dialog and calls no action". No release assertion is removed or weakened.
- **P12-15 Save sits in the bar with `form=`.** Save becomes a `type="submit"` button in the action bar linked to the Reviewed marking form by id. Tests that selected `form button[type=submit]` select by role and name instead.
- **P12-16 Rubric on RadioGroup.** The rubric moves from native radios to the Phase 11 RadioGroup row contract (the 11-03 deviation said Phase 12 takes this), one labelled group per criterion, no default selection, adoption focus goes to the first radio of the group.
- **P12-17 One instance of everything.** Desktop and the tabbed layout render the same single essay, form, suggestion panel and action bar; the breakpoint switches layout with CSS and the Tabs state, never by mounting a second copy. The coordinator never remounts on a tab or breakpoint change.
- **P12-18 Return link in PageHeader.** The raw `<a href="/marking">` moves into PageHeader's breadcrumb slot unchanged, with a source comment on why it is a full navigation (C-12).
- **P12-19 Validation is targeted.** LMS typecheck and lint in full; Vitest for `src/features/marking` and `src/components/ui/tabs`; `tutor-marking.spec.ts` and `tutor-accessibility.spec.ts` in both themes (`IDAMBOX_LMS_THEME=edbright` and `bproton`) on the desktop and mobile projects; axe on `/marking/[submissionId]` at 375, 768 and 1440 in both themes; before/after screenshots at 375 and 1440 in both themes. No backend or CSRM suite, because neither changes.

## Canonical references

- `12-UI-SPEC.md` (this directory)
- `.planning/workstreams/lms/audits/2026-11-25-ui-review/UI-REVIEW.md` UX-05; `CODE-AUDIT.md` C-09, C-12
- `../11-design-system-foundation/11-UI-SPEC.md` (PageHeader, Field, RadioGroup row contract, StatePanel family, guard)
- `apps/lms/src/features/marking/*`, `apps/lms/e2e/tutor-marking.spec.ts`, `apps/lms/e2e/tutor-accessibility.spec.ts`, `apps/lms/e2e/route-inventory.ts`

## Deferred

- Marking queue stat tiles and class switcher (Phase 13, UIX-10).
- Breadcrumbs on other detail routes and the copy pass (Phase 14).
