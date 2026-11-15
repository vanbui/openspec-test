---
phase: 07-tutor-journeys-and-ai-marking
plan: "17"
workstream: lms
status: complete
requirements: [TUT-01, TUT-02, TUT-03, TUT-04, TUT-05]
tasks_completed: 3
---

# Plan 07-17 execution summary

Phase 7's acceptance evidence: a collected real-Strapi Tutor journey from request to publish and reset, a real preview and insights case, a composed Tutor accessibility matrix in both themes, the reached Student real writing cases and the phase-once CSRM app-shell run. Exact results and limits are in [`07-EVIDENCE.md`](07-EVIDENCE.md).

## Delivered

- **Real-backend collection:** `apps/lms/playwright.config.ts` collects `tutor-real-backend.spec.ts` only in exclusive OIDC real-backend mode and ignores it otherwise.
- **Journey runtime:** `apps/backend/tests/helpers/lms-journey-runtime.ts` boots with the composed job worker enabled (`jobWorker: true`, 500 ms poll) so the deterministic writing provider runs for real, and adds two process-only actions: `prepareTutorMarking` (a complete Class A writing scenario through the writing-feedback fixtures, seed data only) and `feedbackJobs` (the persisted job count for one submission). `apps/lms/e2e/real-backend.ts` exposes them.
- **`tutor-real-backend.spec.ts`:** the marking journey and the preview/insights case (see the evidence file for each assertion).
- **`tutor-accessibility.spec.ts`:** queue and workspace states at five widths, keyboard tiers, replacement dialog focus, 320 px reflow, 200 % zoom, forced colours and reduced motion.

## Decisions

- Forced colours runs axe without its colour-contrast rule, because that rule computes from authored colours that forced colours replaces; contrast is asserted in normal mode at every width.
- The journey uses the writing-feedback fixtures' scenario rather than the existing journey homework, whose missing writing type and settings correctly make a request 503.
- The two planned backend files `lms-writing-feedback-journey.integration.test.ts` and the intent integration test were not added; the request integration (both engines) and the real browser journey cover them. `tutor-marking.spec.ts` and `tutor-tests.spec.ts` needed no further change beyond 07-16.

## Changed paths

`apps/lms/playwright.config.ts`, `apps/lms/e2e/real-backend.ts`, `apps/lms/e2e/tutor-real-backend.spec.ts`, `apps/lms/e2e/tutor-accessibility.spec.ts`, `apps/backend/tests/helpers/lms-journey-runtime.ts`, `.planning/workstreams/lms/phases/07-tutor-journeys-and-ai-marking/07-EVIDENCE.md`, `07-VALIDATION.md`. No product code change.

## Validation

See `07-EVIDENCE.md`: real Tutor journey 4/4 per theme, Student real writing 4/4, accessibility plus Tutor tests 74/74 per theme, CSRM app-shell 15/15, CSRM Phase 8 performance 12/12 with no breach, corpus 129/129, LMS typecheck and lint pass. The backend union for the phase is recorded there. The journey runtime helper is used only by the browser child process, so no backend test selection is invalidated by it.
