---
phase: 11-design-system-foundation
plan: 11-04
status: complete
completed: 2026-11-26
commits: [8a54df84, a8c04727]
requirements: [UIX-07, UIX-05]
---

# 11-04 Summary — StatePanel family everywhere

**Module split (refines P11-03).** The family's server-safe members (`EmptyState`, `ExpiredState`, `FailureNotice`, `UnavailableSection`, `LoadingState`) and the new `LiveMessage` live in `src/features/shell/states.tsx`, which has no `'use client'`. `state-panel.tsx` keeps the interactive `StatePanel` and `SectionRefusal` and re-exports the rest, so every earlier import still works. Reason: `state-panel.tsx` imports the account menu's sign-out control, whose server actions import `server-only`. Every page that showed a state would have pulled that chain in (unit tests refused to load), and the account menu itself would have formed an import cycle. Server Components now render a state with no client boundary.

**Additions to the family**
- `LiveMessage`: a one-line live paragraph (`role="status"`, or `role="alert"` with `urgent`) for operation progress, timers and inline failures. It is the one place outside a full state that may write those roles; the 11-05 guard enforces it.
- `announce` on `FailureNotice`, `ExpiredState` and `UnavailableSection` (`alert` default, `status`, `none`): each converted state keeps the role it had, so recoverable waits stay polite (09-07; `enrol.spec.ts` asserts it) and a page's own first render is not announced twice.
- `detail` holds a state's second sentence, so copy stays as it was (P11-05/P11-06).
- `UnavailableSection.title` is optional and it takes a `tone` (an unrecoverable media failure keeps the error tone); `EmptyState` takes `headingLevel`; `LoadingState` takes a `className` and keeps its region name without the ellipsis ("Loading homework"), with the status text "Loading homework…".

**Routed through the family**
- Loading: every Suspense fallback and route `loading.tsx` (page, test, exam, announcement, material, video, practice, progress, marking queue and counts), and the classes, class detail, dashboard, profile and writing skeletons. Four strings gain the ellipsis: "Loading page…", "Loading classes…", "Loading module summaries…", "Loading your profile…" (C-13).
- Failure: page-level refusals in announcements, tests, results, insights, video, practice, progress, writing, class detail and marking detail use `FailureNotice` with the page's own way back, never Retry (P10-07).
- Expired: the marking queue and counts use `ExpiredState`.
- Unavailable: marking counts and queue, progress sections (with their Retry), the PDF viewer, private images, class announcements, exam retry, enrolment choices and the enrolment form's wait notices, stale pages of classes and homework, and the Tutor-on-Student-page notice.
- Empty: marking queue (no rows, no tutored classes), Tutor test preview, enrolment with no open campus, classes (Student and Tutor), dashboard, modules, learner details, writing homework and not-enrolled.
- Inline messages: every remaining status or alert paragraph (saving, checking, timers, inline failures) is a `LiveMessage`; the marking save failure and the access and page error boundaries use the `Alert` primitive.
- `DescriptionList` replaces the profile's hand-built definition list (`a8c04727`, carried from 11-02).

**Duplicate actions removed:** the marking queue's empty state no longer repeats "Refresh marking queue" (the page's own Refresh button stays) and keeps one next step.

**Copy:** headings lose their trailing full stop ("You have no writing homework yet", "Test preview unavailable"); the specs and unit tests that named them were updated.

**Left as they are, named in the guard with reasons:** the shell's `MembershipNotice` banner (`app/(protected)/error.tsx`) and the enrolment confirmation (a success message that takes focus).

**Validation (targeted)**
- typecheck pass; lint 0 violations.
- `vitest related --run` on the 49 changed source files: 27 files, 240 tests pass (after updating four assertions for the moved sentences and the empty preview, which is no longer a status).
- E2E: see `11-VERIFICATION.md`.
