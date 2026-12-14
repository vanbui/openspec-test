---
phase: 16-student-clarity
status: passed
verified: 2026-11-27
scope: targeted
gaps:
  - "PostgreSQL concurrency evidence for the backend items is pending (no PostgreSQL target on this host); SQLite runs do not prove PostgreSQL locking."
  - "Pre-existing, outside Phase 16: contract-catalogue IAM additive assertion, catalogue-reseed /me/access duplicate row, served-operations IAM seed assertion, video-playback seek, refusal-status /homework-videos intermittent."
---

# Phase 16 verification: Student clarity

Verified 2026-11-27 on the Windows host, single-session execution. Validation is **targeted** (`SingleAgentPrompt.md`, "Validation scope"); no suite ran in full. Evidence: `16-BACKEND-EVIDENCE.md` (plans 01–06), `16-WEB-EVIDENCE.md` (plans 07–13), and the plan 16-14 runs below.

## Success criteria

| # | Criterion | Evidence | Result |
|---|---|---|---|
| SC1 | After submitting a test, every list shows Submitted with the score | Item 1 own state (16-01, backend selection); one presenter on tests, class modules, dashboard and To do (16-07, `phase16-work.spec.ts`); an acknowledged submit revalidates this browser's views (16-10, `revalidatePath`); `phase16-work`, `phase16-todo`, `student-journey` green in both themes | TRUE |
| SC2 | An in-progress test shows In progress | Item 1 `IN_PROGRESS` with its attempt id (16-01); `phase16-work.spec.ts` in-progress row and Resume test, both themes | TRUE |
| SC3 | A homework page shows prompt, rubric with total and editor together | 16-09 canonical page; `phase16-writing.spec.ts` both themes | TRUE |
| SC4 | One result page shows right and wrong answers, explanations and "Practise these" | 16-10; `phase16-result.spec.ts` (closed result with no player read, "1.5 out of 5 (30%)", Right/Wrong/Unanswered headers, explanation and C22, named topic link, C23, C19) both themes; real Strapi: the page renders the submitted result ("0 out of 1 (0%)", Wrong) from the self-contained projection | TRUE |
| SC5 | Progress shows a trend per subject and the three weakest topics | 16-12; `phase16-progress.spec.ts` (three weakest and three strongest, ties, unnamed topic, one-answer note; one named trend per subject with gaps, C25 and the Show test scores table) both themes | TRUE |
| SC6 | A practice answer changes mastery | Item 3 (16-06, backend selection); **real Strapi** (`student-real-backend.spec.ts`, phase16): one committed practice answer adds one observation (total +1 over the submitted answer, correct +1); replaying its request id changes nothing | TRUE |
| SC7 | Any subject can be practised without a test first | Item 2 (16-02, 16-03); 16-11 `phase16-practice.spec.ts` both themes | TRUE |

## Requirements

| Requirement | Plans | Evidence | Result |
|---|---|---|---|
| STU-18 own test state everywhere | 01, 07, 08, 10 | SC1, SC2 | Met |
| STU-19 To do grouped Overdue / This week / Later with class | 08 | `phase16-todo.spec.ts` both themes; Sydney-week boundary unit tests (16-08) | Met |
| STU-20 one writing page | 09 | SC3 | Met |
| STU-21 one result page, n of m (x%), right/wrong, explanations, topics, timer label | 04, 10 | SC4; timer origin: `online-test-player.spec.ts` (expiry sends `TIMER_EXPIRED`, the result shows C19), one warning at a quarter of a ten-minute test; real Strapi: the stored first origin survives a `TIMER_EXPIRED` replay | Met |
| STU-22 trend per subject with test names; strongest and weakest topics with a practise link | 06, 12 | SC5 | Met |
| STU-23 practice in mastery; practise any subject and topic; missed questions join practice automatically | 02, 03, 05, 06, 10, 11, 12 | SC6, SC7; **real Strapi**: after an explicit submit with a wrong answer the missed question is in practice exactly once before any result visit, and a replay adds no second item; the result page offers the optional repair only as an explicit, acknowledged action | Met |
| STU-24 announcement links, all-announcements list, no internal metadata or refresh | 13 | `phase16-announcements.spec.ts` and `announcements.spec.ts` both themes; `announcement-body.test.ts` (schemes, punctuation, long URLs, line breaks) | Met |
| STU-25 phones lead with a summary and collapse secondary detail | 07–13 | Owning specs' `inventoryGate()` at 320/375/768/1440; result and progress disclosures closed below 768 and open above (`phase16-result`, `phase16-progress`); the Student accessibility matrix in both themes (union below) | Met |

## Scope and release boundaries (real Strapi, both themes)

`student-real-backend.spec.ts --grep phase16`, desktop and mobile, EdBright 2/2 and BProton 2/2, against a disposable SQLite Strapi through the existing journey runtime (no new transition, persona or seed):

- revoked class membership: the result read is 403 with no question text, the result page is a document 404, and a new practice answer is 403;
- the result is the attempt's own projection with this test's definition, its subject-level and the stored origin `EXPLICIT`; `assertUniqueTestAttempt` holds after the replay;
- objective-test correctness is released at the Student's own submission, as in v1.0 (P16-21); writing stays published-only (16-09 and the existing writing real-service case, unchanged).

Not proved against real Strapi here, and left to the existing fixture evidence: bank eligibility with closed MODULE tests and an honest empty bank (16-02/16-03 backend selections and `phase16-practice.spec.ts`), and removal of an entrance assignment after a selection. Those need new journey-runtime transitions in `apps/backend/tests/helpers`, which this plan's scope excluded.

## Phase union (16-14 task 2)

One run per theme on the final tree (after the 16-10, 16-12 and 16-13 commits), fixture journey mode, desktop and mobile: `phase16-work`, `phase16-todo`, `phase16-writing`, `phase16-practice` and the whole `student-accessibility.spec.ts` (every Student route and state, four-width inventory gates; `/tests/[testId]/analysis` and `/submissions/[submissionId]` are admitted redirects with their own owning specs).

| Theme | Result |
|---|---|
| EdBright | 222 passed, 20 skipped, 0 failed |
| BProton | 222 passed, 20 skipped, 0 failed |

The 20 skips per theme are project-scoped (the inventory gates run once per theme in the 1440 project, which drives all four widths). The 16-10/12/13 selections (`16-WEB-EVIDENCE.md`) were not repeated here because nothing under them changed after their green runs. Route inventory: `/todo` and `/announcements` are rendered entries; `/submissions/[submissionId]` and `/tests/[testId]/analysis` are redirects (`route-inventory.test.ts` green). No axe rule is disabled and no route is exempt.

**Code review:** inline, per plan, of every diff before its commit (server-side admission before streaming; no new transport; no raw identifiers in copy; release gates unchanged). No separate review run.

## Standing gate (D-21), targeted

- **Backend:** plans 01–06 ran B1 and their selections plus both authorization matrices and the served/contract tests (`16-BACKEND-EVIDENCE.md`); nothing under `apps/backend` changed since, so they were not re-run. The backend test helpers were recompiled (B1 build steps, clean) for the real-backend runs.
- **Contract:** `pnpm --dir apps/lms api:check` clean; `pnpm --dir apps/csrm api:check` regenerated with no diff (2026-11-27, final tree).
- **CSRM:** no CSRM file, shared package, grant loader, global policy or measured Phase 8 route changed; CSRM consumer E2E and `performance.spec.ts` excluded for that reason.
- **Not run in full:** the backend, CSRM, whole-LMS unit and E2E, and performance suites.

## Debt carried

- PostgreSQL concurrency evidence (backend items 2, 5, 6): pending, not passed.
- Pre-existing failures outside Phase 16: `contract-catalogue` IAM additive assertion; `catalogue-reseed` `/me/access` duplicate row; `served-operations` IAM seed assertion; `video-playback.spec.ts:29` seek; `refusal-status.spec.ts:26` `/homework-videos` intermittent (1 failure in BProton, then 3/3 alone).
- From Phase 15: the QA-07 rejected-enrolment fixture (Phase 23), J6 client-navigation feel against a real backend.
- The older real-backend cases in `student-real-backend.spec.ts` and `milestone-journey.spec.ts` were updated for the new result page but not run (only the `phase16` case was selected). Two of their assertions predate items 5 and 6: an empty practice set before the repair, and a revoked entrance result that still reads 200. Reconcile them before the next full real-backend run.
- Accepted limits: an empty eligible bank shows C8b; a legacy attempt's origin is `UNKNOWN` and shows no timer claim.
