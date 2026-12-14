# Phase 19 operator gate (2026-11-28)

Phase 19 stops after discussion at two operator gates. Nothing past the context is planned or built.

| # | Record | What is needed | Recommendation |
|---|---|---|---|
| 1 | `docs/contract-gaps/lms-phase-19-schedule-maintenance.md` | Decision 2, Phase 19 part: who generates, cancels, moves and books make-ups before ADM-03. Option A, B or C in "Operator decision" | Option A: centre staff in Strapi admin; Tutors take the roll in the web app |
| 2 | `docs/contract-gaps/lms-phase-19-timetable-attendance.md` | Approval of two new content types (`lms-session`, `lms-attendance`), their JDL entries, four operations and three LMS functions | Approve as written (under option B, three Tutor writes would be added by amendment first) |

**Validation:** docs only. No code, specification, JDL, content type or grant changed, so no tests ran (`SingleAgentPrompt.md`, "Validation scope", docs-only row).

**Resume:** once both "Operator decision" lines are filled in, run `/gsd-ui-phase 19 --ws lms` (the roadmap marks Phase 19 as a UI phase), then `/gsd-plan-phase 19 --ws lms`.
