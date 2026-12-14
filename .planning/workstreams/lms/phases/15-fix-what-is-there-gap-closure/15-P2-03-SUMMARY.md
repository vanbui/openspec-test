---
phase: 15-fix-what-is-there-gap-closure
plan: P2-03
requirements: [STU-14, STU-17]
status: complete
---

# 15-P2-03 summary: "n out of m" scores, plain copy and one release name

## What changed

- **Writing scores (STU-14).** `features/writing/rubric-presentation.ts` derives each criterion's maximum from its highest authored tier (0 counts), and the total from every criterion. It takes the achieved tier's own description only when exactly one tier has the selected points. Missing, invalid, fractional, negative or repeated tier points, and repeated or missing criterion IDs, leave the value unavailable: it is never guessed or rounded into another tier.
  - Students (published projection only, no extra read): "Score: 6 out of 8", each criterion "2 out of 4 · Some clear ideas", or "Score unavailable" / "Description unavailable".
  - Tutors: the rubric reads "Score: n out of m", or "Subtotal: n out of m · k criteria still to mark"; an invalid rubric reads "Rubric unavailable. Check the marking before publishing.". The publish review shows "Saved score: n out of m", and rubric lines read "Ideas: 2 out of 2 (Clear ideas)". `rubricScore` also returns `maximum`; the publish gate is unchanged.
- **Test scores (STU-14).** `resultScore` reads the server's score (or the sum of awarded points) out of the sum of the questions' points. The maximum is unavailable when any question has no points. Results read "Submitted · Score: n out of m" and each question "Points: n out of m". Chart percentages and percentiles are unchanged.
- **One release name (STU-17).** Students: "Feedback ready" (timestamp "Feedback ready {centre time}"), "Your Tutor is checking your writing." before then, and "Your Tutor has not added a comment." when there is no comment. Tutors keep Publish/Published. No audience-facing "release/released" remains in `apps/lms` (internal field names unchanged).
- **Year 3 copy in the test player (STU-17, LUAT-050).** For example:
  - "Your answers save as you go. Use this test in one tab only: answers saved in another tab replace these."
  - "We will save your answers, then send them. You can't change them after this."
  - "Time is up. You can't change your answers now."
  - "Time left:"
  - "Other questions"
  - "You can answer the questions after you start the test."
  The writing editor's copy is in P2-02. The warnings (final submission, timed attempts, unsaved work, another tab) are all kept.

## Deviations

- The test confirmation title stays "Submit this test?" (already plain, and pinned by five journeys) instead of "Send your answers?".
- The plan's "When time runs out, we will send your answers." was not used: a timed attempt is not sent automatically at expiry, so the player says it has not been sent yet.
- Voice-guide reconciliation (centre time, audience terms) is a documentation follow-up.

## Validation (targeted)

| Check | Result |
|---|---|
| LMS typecheck, lint (guard) | Clean; 0 violations |
| `vitest run src/features/marking src/features/writing` | 648/648 after updating 11 stale score/copy assertions |
| `rubric-presentation.test.ts` (6 out of 8, zero-only rubric, invalid tiers, repeated IDs, no rounding, out-of-range) | Pass |
| `result-schema.test.ts` (`resultScore`) | 4/4 |
| `vitest related` on the test player, question list, introduction and result | 63/63 |
| E2E, EdBright, desktop and mobile: writing-release, tutor-marking, online-test-player, online-test-result, exam-link, student-accessibility, tutor-accessibility, student-journey, writing | First run: 457 passed, 19 failed, 32 skipped. All 19 were stale score copy ("Final score: 0 points", "Score: 0", "Score not available"). Fixed, and the student stand-in's published read now carries the homework rubric, as the real read does. The affected specs then passed inside the P2-04 union and its reruns |

Real-backend specs (`milestone-journey`, `student-real-backend`) had their score assertions updated to the "out of" form but were not run (real backend not reached).

Files that carry both P2-03 and P2-04 changes (`result-view.tsx`, `test-view.tsx`, several E2E specs and the student stand-in) are committed with P2-04.
