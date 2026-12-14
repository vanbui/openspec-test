# Phase 20 operator gate (2026-11-28)

Phase 20 stopped after discussion at four operator gates. **All four decided by the operator (vanbui) on 2026-11-28, each as recommended:** decision 1 option A; decision 5 option A with existing learners "not given"; decision 8 option A; the datamodel and contract record approved as written.

| # | Record | What is needed | Recommendation |
|---|---|---|---|
| 1 | `docs/contract-gaps/lms-phase-20-parent-role.md` | Decision 1: option A, B or C, and items 1 to 7 (reverses D-26) | Option A: a Parent Role linked to children, read-only family views |
| 2 | `docs/contract-gaps/lms-phase-20-ai-consent.md` | Decision 5: option A or B; with A, the default for existing learners and drafts after withdrawal | Option A, existing learners "not given", drafts kept |
| 3 | `docs/contract-gaps/lms-phase-20-personas.md` | Decision 8: option A, B or C, and the persona table | Option A: all five personas now |
| 4 | `docs/contract-gaps/lms-phase-20-families-consent.md` | Approval of three content types, seven optional enrolment fields, nine operations (one public), the AI refusal, a Role, two Functions, admin pages and the 24-month retention job | Approve as written (it follows option A of 1, 5 and 8, and lists what changes otherwise) |

**Validation:** docs only. No code, specification, JDL, content type or grant changed, so no tests ran (`SingleAgentPrompt.md`, "Validation scope", docs-only row).

**Resume:** once the four "Operator decision" lines are filled in, run `/gsd-ui-phase 20 --ws lms` (the roadmap marks Phase 20 as a UI phase), then `/gsd-plan-phase 20 --ws lms`.
