---
phase: 13
status: passed
validation: targeted
verified: 2026-11-26
gaps:
  - "SC2 met on a narrower reading (P13-01): only the Awaiting publish tile filters; Submitted and Published need the proposed contract change docs/contract-gaps/lms-marking-queue-status-filters.md (not pursued). Accepted by the operator on 2026-11-26."
  - "UIX-10 'unread announcements' shown as 'New' (last 7 days), P13-02: there is no read state in the data model. Accepted by the operator on 2026-11-26."
  - "tutor-marking.spec.ts:563 (sc1, mobile, Phase 12 workspace) is intermittent: not reached by this change set; see below."
---

# Phase 13 verification: Dashboards, lists and progress

**Result: passed (targeted validation), with the two narrower readings above for the operator.** Start `ca6ac8a2`, end `ebbe78d4`.

## Change set

`git diff --name-only ca6ac8a2..HEAD`: 43 files under `apps/lms` (source, unit tests, E2E specs), plus this phase directory and `docs/contract-gaps/lms-marking-queue-status-filters.md` (a proposal record, no contract change). **Nothing under `apps/backend`, `apps/csrm`, `packages/` or `docs/references/` changed.**

## Checks selected and why

| Changed area | Check | Why |
|---|---|---|
| `apps/lms` (every file) | `pnpm --dir apps/lms typecheck`, `pnpm --dir apps/lms lint` (includes the semantic-style guard over both applications) | Whole-package checks always run |
| `apps/lms/src` | `vitest related --run` on the 26 changed source files | Unit tests the change reaches |
| Dashboard, homework, tests, classes, marking queue, progress routes | The E2E specs that drive them (list below), desktop 1440×900 and mobile 375×812, both themes | Routes the phase touches |
| Backend, CSRM, shared packages | Nothing | Not in the change set |

E2E selection: `dashboard-lists` (new), `tutor-marking`, `writing`, `progress`, `student-accessibility`, `tutor-accessibility`, `shell-journey`, `shell`, `states`, `scope-isolation`, `responsive`, `accessibility`, `student-journey`, `tutor-tests`, `role-correct-journeys`, `online-test-player`, `announcements`. All runs used `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1` against the isolated stand-in, with `IDAMBOX_LMS_THEME` set explicitly.

## Results

- **Typecheck:** clean. **Lint:** 0 violations (884 files scanned, CSRM and LMS). CSRM's result is unchanged, because no CSRM file or guard rule changed.
- **Unit:** `vitest related` 1141/1141 (65 files) on the full change set. After the 13-05 fixes, the touched areas were re-run: 389/389, then progress, components and queue 80/80.
- **E2E EdBright, first run:** 605 passed, 19 failed, 80 skipped. Every failure came from this phase's markup and was fixed:
  - Link names changed by an `aria-label` on title links. WorkListItem now keeps the title as the link unless the item has an action label.
  - The tutor module-note ledger read in `role-correct-journeys`.
  - The `dd` count selectors in `tutor-marking`.
  - The Tutor fixture's fixed `pageSize`. It now echoes the requested size, as Strapi does.
- **E2E EdBright, re-run of the affected specs:** 462 passed and 4 failed (two tests, both from the test-list link name). After that fix, `online-test-player:8`, `student-journey` and `dashboard-lists` all passed: 12/12.
- **E2E BProton, full selection on the fixed code:** 627 passed, 1 failed (`tutor-marking.spec.ts:563`, see below), 78 skipped.
- **After the table fix** (headers no longer break mid-word): the table-reaching cases of `dashboard-lists`, `progress` and `tutor-marking` passed 67/67 in each theme.
- **Skips:** they are project-scoped (desktop-only or mobile-only cases run in their own project) or the opt-in screenshot case. No selected journey skipped for a missing environment.

### Intermittent, not reached by this phase

`tutor-marking.spec.ts:563` "sc1: focus and caret stay above the bar at 375 while tabbing through Marking" (mobile, `/marking/[submissionId]`). It failed once in the first EdBright run and passed in the EdBright re-run. It failed once in the BProton run, then passed 1 of 3 when repeated alone. In the failures, the Tab sequence reaches the action bar after Feedback, before Correction and the rubric.

The workspace's own files did not change in this phase. The only change under `features/marking` that the workspace imports is `marking-schema.ts`, where `markingQueueRowModel` (a queue-only pure function) gained `submittedAt` and `status`. Phase 12 recorded this test passing. **Owner:** Phase 12 follow-up or a quick task. It is recorded in `STATE.md`.

## Success criteria

1. **SC1, true.** The Student dashboard shows "Next up" above the classes, with at least one actionable item on the seed: an Open test and a Draft homework (`dashboard-lists.spec.ts` SC1, both themes and viewports, axe clean, no overflow). The Tutor dashboard shows "To mark" for each class (`tutor-marking.spec.ts` SC1/SC2).
2. **SC2, true on the narrower reading P13-01 (accepted by the operator on 2026-11-26).** The "Awaiting publish" tile is a link that filters to the queue (`aria-current="true"`). "Submitted" and "Published" are counts, because no existing read filters by them. The class switcher is labelled "Class context", with a hint.
3. **SC3, true.**
   - Homework, online tests, class modules and the marking queue use `WorkListItem`: a type icon with the type in text, the title, the class where the read gives one, the date, a status Badge and one link.
   - "Not provided" and "Saved state" are gone, and durations read "10 min".
   - The marking queue's desktop table and both progress tables scroll inside `ScrollableTable` regions. Every list page passes the page-overflow check at 375px, as asserted in `dashboard-lists`.
4. **SC4, true.**
   - The score trend is an SVG chart with axis labels, and its table stays visible as the text alternative.
   - An unrecorded history shows one empty state and no tables.
   - Subject and level names are hidden when they are not available, and knowledge points are numbered.
   - The caveats are in "About this data".

## Browser evidence

`screenshots-after/`: the Student dashboard, homework, tests, class and progress pages, in both themes at 1440 and 375, captured by the opt-in screenshot case of `dashboard-lists.spec.ts`. The dashboard, mobile class and mobile progress images were reviewed. That review found the mid-word table breaks, which are now fixed (`ebbe78d4`). axe (WCAG 2.2 AA tags) is clean on the dashboard, homework, tests and class pages in both themes and both viewports (`dashboard-lists.spec.ts`). The existing accessibility matrices passed for the progress and marking pages, apart from the intermittent workspace test above. The isolated harness fails a run on console errors where its specs assert it.

## Not run in full

- The backend suite, the CSRM unit and E2E suites, the real-backend LMS specs and the performance spec: none is reached by this change set.
- The whole LMS unit suite: the `related` selection was run instead.
- The whole LMS E2E suite: the selection above was run. Specs that do not drive a changed route were not run (for example `exam-link`, `enrol`, `private-media`, `video-playback`).

A milestone audit should run these in full.
