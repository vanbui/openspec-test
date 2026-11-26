---
phase: 09-hardening-and-uat
plan: "01"
status: complete
completed: 2026-11-18
commits: [38f819ce]
requirements: [QA-01]
---

# 09-01 Summary: the milestone journey

- `apps/lms/e2e/milestone-journey.spec.ts`: three tests on real Strapi (homework marked with AI assistance and published; test with autosave across a reload and a released result; the dual-application person refused across applications). Release-gate assertions read Strapi responses, not only pages.
- Fixture support: `prepareMilestoneHomework` (a fully configured Class A writing homework with no submission) in `apps/backend/tests/helpers/lms-journey-runtime.ts` and `apps/lms/e2e/real-backend.ts`; `scenario(text, { submit: false })` in `lms-writing-feedback-runtime.ts`.
- `apps/lms/playwright.config.ts` admits the new spec in real-backend mode only.
- `prepareTutorMarking`'s result guard now checks `tutorSubmissionId`, because the milestone result type also has `homeworkTitle` (`next build` type-checks `e2e`, `pnpm typecheck` does not).

Two first-run failures were the spec's own assumptions: the homework page lists the new submission as a link instead of showing it inline, and a reload returns to the test intro, so "Start / Resume test" resumes the attempt. No product change was needed.

Results are in `09-EVIDENCE.md` § QA-01: journey 6/6, scope isolation 18/18, Tutor real backend 4/4, nothing skipped. The deviation for `csrm-token-regression.spec.ts` is recorded there.

Checks: `apps/lms` typecheck and lint, and the three runs above. The backend test-helper changes are covered by those runs; no backend product code changed.
