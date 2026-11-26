---
phase: 09-hardening-and-uat
plan: "03"
status: complete
completed: 2026-11-18
commits: [eca8f93c, 07605cff]
requirements: [QA-03]
---

# 09-03 Summary: the LMS performance baseline

- Ported `performance-metrics.ts` and its tests into `apps/lms` (15 pass; no import from `apps/csrm`).
- `apps/lms/e2e/performance.spec.ts` follows the CSRM Phase 8 method on the real-backend harness. It is gated on `LMS_E2E_PERFORMANCE=1` and admitted only in real-backend mode by `playwright.config.ts`.
- `docs/performance/lms-phase-09-baseline.md`: 11 routes, all within CSRM's ceilings, no overrides.
- Defect found and fixed: the client's per-module resource cap of 100 failed the class page for valid data (`classes-schema.test.ts`).
- Deviation: `/tests/[testId]/result` was replaced by `/tests` and `/submissions/[submissionId]`, because measuring a result needs a submitted attempt per sample.
- Not run: the CSRM performance spec. CSRM is untouched by this plan; it runs in the 09-08 gate.
