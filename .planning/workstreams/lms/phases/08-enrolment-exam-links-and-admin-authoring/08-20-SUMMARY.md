---
phase: 08-enrolment-exam-links-and-admin-authoring
plan: "20"
gap_closure: true
status: complete
completed: 2026-11-18
requirements: ["ENR-01", "ENR-02", "ENR-03", "ENR-04", "ENR-05"]
---

# 08-20 Summary: gap-closure exit

- **Task 1:** backend union (the plan's 34 files plus `lms-transport-contract.unit`, `lms-token-binding.unit` and `http-hardening.integration`) on SQLite and the disposable PostgreSQL gate: 2,039 tests, 0 skipped. One PostgreSQL-only failure, in `lms-endpoints-enrolment` (its first PostgreSQL run), was test-side time-zone handling; fixed in `f3aeb01c` and then 29/29 on both engines. Contracts clean, typechecks pass, the Phase 4 contract check verifies.
- **Task 2:** LMS lint clean. LMS unit: the whole suite (1,310) ran, because `vitest related` could not resolve the change list. LMS E2E per theme passed (enrol 12/12, exam and player 100/100, real-backend exam link 2/2). CSRM performance 14/14 within budget, re-run for 08-19's shared middleware.
- **Task 3:** live journey with throwaway Keycloak 26.6.1 and Mailpit, after the operator approved amendment 2 (A, A). It passed end to end, and it found one defect: the side-panel wrapper showed the panel only for PENDING, which hid 08-15's resend. Fixed in `ab2cd56a` and re-checked live. It also confirmed 08-14's single POST on a double-click.
- **Task 4:** `08-UAT.md` (tests 3 and 4 pass, both gaps resolved; 5 passed, 0 issues, 4 pending for the operator), `08-EVIDENCE.md` (gap sections, criteria, not-run-in-full list, deferred findings, handoffs), `REQUIREMENTS.md` traceability note, `ROADMAP.md` (gap plans ticked, 20/20, Phase 8 complete), `STATE.md`.

Deviations: the plan's `GAP_BASE` predates a default-branch merge, so the change set is measured from the session start (`45a36bac`). The union adds three reached files. The live-journey toast was not captured; the outcome is shown by the response and the log.

Resume: `/gsd-discuss-phase 9 --ws lms`.
