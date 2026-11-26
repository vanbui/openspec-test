---
phase: 10-role-correct-journeys-and-error-recovery
plan: "02"
status: complete
requirements: ["UIX-03"]
commits: ["ba7df3b1"]
---

# 10-02 summary: honest recovery for content without class context

## What changed

- `features/shell/result.ts`: `canRetryFailure` allows Retry only for network/service outages and rate limits.
- `features/shell/content-recovery.tsx`: one outcome component for material and announcement pages: missing context ("Open this from your class", View my classes, no request), a Tutor on a Student page ("opens for Students", Return to class), an ended session (Sign in again with the validated return path), a transient failure (Retry), and anything else (one way back, no Retry).
- `route-registry.ts` `isTutorWithoutEnrolment`, shared by the class page, Profile, material, announcement and homework services.
- Homework: a Tutor on a Student homework URL gets "This page is for Students" with Open marking, never the enrolment notice.
- Class modules, class materials and learner details drop Retry for failures that a repeat cannot fix (`FailureNotice`).
- Tests: `content-recovery.test.tsx`, `writing-view.test.tsx`, `e2e/content-recovery.spec.ts`.

## Validation

Targeted checks for the whole phase are in `10-VERIFICATION.md`.

## Deviations and gaps

Planned Retry-After edge cases are covered by the existing `StatePanel` tests; `responseFailure` still maps unexpected statuses to `service` (Retry allowed), which errs on the side of a working Retry.
