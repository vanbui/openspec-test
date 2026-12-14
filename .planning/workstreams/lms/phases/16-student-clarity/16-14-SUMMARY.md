---
phase: 16-student-clarity
plan: "14"
requirements: [STU-18, STU-19, STU-20, STU-21, STU-22, STU-23, STU-24, STU-25]
status: complete
---

# 16-14 summary: real-service journeys and phase verification

Start revision `0fa2b9f2`. Test and planning files only: `apps/lms/e2e/student-real-backend.spec.ts` gained one `phase16`-tagged case. No production code, backend helper, seed, persona, contract or dependency changed.

## Task 1: actual Strapi

The `phase16` case uses the existing journey runtime transitions (`prepareTestDetail`, `prepareClosure`, `assertUniqueTestAttempt`, `revoke`). A wrong answer is submitted explicitly; the missed question is then in practice exactly once before any result visit (item 6). The result read carries this test's definition, its subject-level and the stored origin `EXPLICIT`, which a `TIMER_EXPIRED` replay does not change (item 5). The page renders the result ("0 out of 1 (0%)", Wrong, no timer claim, no Analysis toggle). One committed practice answer adds one observation to the topic, and replaying its request id adds none (item 3). After the class membership is revoked, the result read is 403 with no question text, the page is a document 404, and a new practice answer is 403.

The backend test helpers were recompiled with the B1 build steps (clean). Results: EdBright 2/2 and BProton 2/2 (desktop and mobile).

**Not covered against real Strapi:** bank eligibility and the honest empty bank, and removing an entrance assignment after a selection. Both need new journey-runtime transitions in `apps/backend/tests/helpers`, which this plan's file scope excluded. They keep their backend-selection and fixture evidence.

## Task 2: inventory and phase union

Every route and state ownership was already reconciled by plans 08, 09, 10 and 13. `/todo` and `/announcements` are rendered entries; `/submissions/[submissionId]` and `/tests/[testId]/analysis` are redirects. The phase union ran once per theme: 222 passed, 20 project-scoped skips, 0 failed in each. LMS and CSRM `api:check` are clean on the final tree. The full requirement and criterion mapping is in `16-VERIFICATION.md`.
