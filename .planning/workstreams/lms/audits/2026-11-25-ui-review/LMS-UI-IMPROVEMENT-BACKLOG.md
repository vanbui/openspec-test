# LMS UI improvement backlog: milestone brief

**For:** `/gsd-new-milestone --ws lms` (use as the milestone brief, or merge it into the v1.1 brief being prepared).
**Source:** `UI-REVIEW.md` (findings UX-01 to UX-15, 15/24) and `CODE-AUDIT.md` (C-01 to C-16) in this folder. Screenshot evidence is in `screenshots/`.
**Proposed milestone name:** v1.1 LMS UI Consistency and Usability.

## Milestone goal

Every LMS page uses one set of shared page, form, list and state components. Every role reaches a page that is meant for it. A Student or Tutor can see what to do next from the dashboard. Marking is comfortable on a phone. All of this stays inside the BProton/EdBright design contract and is guarded against regression by automated checks.

## Constraints (carry into every phase)

- `apps/lms` only, plus additive lint and test tooling. No change to authorisation semantics; the shared backend changes only through a recorded contract gap (see UIX-02).
- Semantic tokens only. The 05-UI-SPEC typography contract applies: four sizes, weights 400 and 500.
- Both build themes must pass: **EdBright (the default) and BProton**. This audit rendered BProton only, so every phase verifies both.
- shadcn/ui first. Add a primitive with the shadcn CLI before hand-rolling one. Use no new runtime dependency unless the phase records a reason (a chart library, for example; prefer an accessible SVG).
- Each phase ships tests: Vitest for components, and Playwright plus axe across `e2e/route-inventory.ts` at 375, 768 and 1440 for routes it touches. It also ships before/after screenshots for both themes.
- AI output stays advisory, and publish stays the only release, through any marking redesign.
- Keep JDL and domain terminology (Student, Tutor, Writing homework, Online test, Knowledge point).

## Out of scope for this milestone

Dark mode (UX-15 asks only for a decision record), new Tutor authoring pages (ADM-02), the data migration, deployment, and the deferred v1.0 UAT and verification carry-ins. Those stay in their own brief. Run this milestone after the deferred UAT, or alongside it, so UAT does not chase moving screens.

## Prioritised backlog

Priority: **P0** = a broken or misleading journey; fix first. **P1** = foundation that unblocks consistent fixes. **P2** = high-value usability. **P3** = polish and guards.

| Pri | Req ID | Requirement (outcome) | Findings | Size |
|---|---|---|---|---|
| P0 | UIX-01 | Each module item on a class page opens a page meant for the viewer's role. A Tutor never sees "You are not enrolled", "not available to you" or "Learner details" for their own class. | UX-01 | M |
| P0 | UIX-02 | Tutor access to class materials and announcements is decided: either a contract gap is recorded and implemented server-side, or the items are rendered as non-links for Tutors with a label. | UX-01 | S–M |
| P0 | UIX-03 | Branded root `not-found` and `global-error` pages, and exam-link invalid, expired, closed and used states with an explanation and a next step. Missing-context URLs show "Open this from your class", not a Retry. | UX-02, C-04 | M |
| P1 | UIX-04 | A `PageHeader` component (breadcrumb or back link, serif h1, lead, actions) is used by every route. Marking h1s match the rest of the app. | UX-03, UX-09, C-02, C-11, C-12 | M |
| P1 | UIX-05 | The typography contract is enforced: no weight 600, no non-alias sizes, no px font sizes in CSS. A `DescriptionList` component with one label style. | UX-03, C-01, C-08 | M |
| P1 | UIX-06 | Form primitives: shadcn Input, Textarea, Label, Select, RadioGroup and Checkbox, plus a `Field` wrapper (hint, error, `aria-describedby`, `aria-invalid`, 44px height). Every form in the app is migrated to them. | UX-04, C-03, C-07, C-14 | L |
| P1 | UIX-07 | A single StatePanel family (empty, error, refused, expired, rate-limited, loading skeleton, and an in-page "unavailable section") is used by every route and section. There are no duplicate actions and the copy rules are normalised. | UX-08, C-10, C-13, C-15 | M |
| P1 | UIX-08 | A `PublicFrame` layout is shared by sign-in, enrol, exam, not-found and global-error, with the product lockup and a skip link. | UX-12, C-05 | S |
| P2 | UIX-09 | Marking workspace redesign: a sticky essay column on desktop, one sticky action bar (Save, Review and publish with its inline blocking reason, Reset), AI suggestions next to Feedback, a one-line status, and Essay/Marking/AI tabs on mobile. The component is split and formatted first. | UX-05, C-09 | L |
| P2 | UIX-10 | The Student dashboard shows "Next up" (homework due, open tests, newly published feedback, unread announcements). The Tutor dashboard shows a "To mark" count per class. Marking stat tiles filter the queue, and the class context has a switcher. | UX-06 | L |
| P2 | UIX-11 | List and card patterns: title, type icon, class, due date, a status Badge and one primary action, for Homework, Online tests, class modules and the marking queue. Empty fields are hidden and durations formatted. shadcn Table and Badge plus a `ScrollableTable`. | UX-07, C-06 | M |
| P2 | UIX-12 | Progress: an accessible score-trend chart with a table alternative, one empty state instead of empty tables, unavailable names hidden, and the caveats moved into an "About this data" disclosure. | UX-06, UX-10 | M |
| P2 | UIX-13 | Responsive navigation: an icon rail or the drawer below 1024px, and breadcrumbs on every detail route. | UX-09 | S–M |
| P3 | UIX-14 | A compact PDF viewer toolbar (icon group, page indicator, zoom in an overflow menu on mobile), "Page text" in a disclosure, one refresh action. | UX-11 | S |
| P3 | UIX-15 | A copy pass with a short voice guide in `docs/`: no system or implementation terms in Student or Tutor copy, local times, status Badges instead of "Saved state". | UX-10, C-13, C-15 | S |
| P3 | UIX-16 | Accessibility residuals: class cards use one title link with a stretched hit area, all targets are at least 24px (44px for controls), and an axe gate runs across the full route inventory at three viewports and both themes. | UX-13 | S |
| P3 | UIX-17 | The semantic-style guard also catches weights, sizes, arbitrary px values and px values in CSS. | UX-14, C-16 | S |
| P3 | UIX-18 | An ADR records the dark-mode decision: stay light-only, or schedule `prefers-color-scheme` support as its own later phase. | UX-15 | XS |

## Suggested phase breakdown

The phases continue the v1.0 numbering. Phases 10 and 11 are sequential. Phases 12 to 14 can run in parallel once 11 lands, because each owns different files.

| Phase | Name | Requirements | Depends on | Notes |
|---|---|---|---|---|
| 10 | Role-correct journeys and error recovery | UIX-01, UIX-02, UIX-03, UIX-08 | none | The P0 fixes. Any backend change is a contract-gap batch under the shared-backend rules. |
| 11 | Design-system foundation | UIX-04, UIX-05, UIX-06, UIX-07, UIX-17 | 10 | Add the primitives and migrate every route. The guard lands last so it starts green. Needs a UI-SPEC (`/gsd-ui-phase`). |
| 12 | Marking workspace redesign | UIX-09 | 11 | UI-SPEC with desktop and mobile wireframes. Keeps the publish-only release and the advisory-AI rules. |
| 13 | Dashboards, lists and progress | UIX-10, UIX-11, UIX-12 | 11 | May need dashboard aggregation from existing endpoints. Record a contract gap if a new read is needed. |
| 14 | Navigation, media and polish | UIX-13, UIX-14, UIX-15, UIX-16, UIX-18 | 11 | Ends with a full re-run of this audit (`/gsd-ui-review --ws lms`); target 21/24 or better. |

## Milestone acceptance criteria

1. A Tutor and a Student can each open every link on their own class page and land on a page meant for their role. This is proven by a Playwright test that clicks every module item for each development identity.
2. Every route in `e2e/route-inventory.ts` passes axe (WCAG 2.2 AA) with no horizontal overflow at 320, 375, 768 and 1440 in both themes.
3. `pnpm --filter @idambox/lms lint` fails on weight 600, non-alias text sizes, arbitrary px values and colour literals.
4. Every h1 renders through `PageHeader`, and every empty, error or loading state renders through the StatePanel family (checked by a grep test or lint rule).
5. On a 375px viewport a Tutor can save and publish marking without scrolling to find the actions, while still seeing the essay on demand.
6. The dashboard shows each identity at least one actionable item when the seed has one (homework due for the Student, a submission to mark for the Tutor).
7. A re-run whole-app UI review scores 21/24 or better, with no High findings.

## Evidence index (for planners)

| Finding | Key screenshots (`screenshots/`) |
|---|---|
| UX-01 | `tutor-one__homework-id__desktop.png`, `tutor-one__materials-id-q__mobile.png`, `tutor-one__profile__desktop.png` |
| UX-02 | `public__does-not-exist__mobile.png`, `public__exam-not-a-real-token__desktop.png`, `student-one__materials-id__desktop.png` |
| UX-03 | `tutor-one__marking__desktop.png` against `tutor-one__classes__desktop.png`; `student-one__tests__desktop.png` |
| UX-04 | `student-one__progress__desktop.png`, `tutor-one__marking-id__desktop.png` |
| UX-05 | `tutor-one__marking-id__desktop.png`, `tutor-one__marking-id__mobile.png` |
| UX-06 | `student-one__dashboard__desktop.png`, `tutor-one__dashboard__desktop.png`, `student-one__progress__desktop.png` |
| UX-07 | `student-one__homework__tablet.png`, `student-one__tests__desktop.png`, `student-one__classes-id__desktop.png` |
| UX-08 | `tutor-analyst__marking__desktop.png`, `student-one__practice__desktop.png` |
| UX-09 | `student-one__dashboard__tablet.png`, `tutor-one__marking-id__desktop.png` |
| UX-11 | `student-one__materials-id-q__mobile.png` |
| UX-12 | `public__sign-in__mobile.png`, `public__enrol__desktop.png`, `public__exam-not-a-real-token__desktop.png` |
| UX-13 | `forced-colors__classes__desktop.png`, `tutor-analyst__marking__desktop.png` |
| UX-15 | `os-dark__dashboard__desktop.png` |
