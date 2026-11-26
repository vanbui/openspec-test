---
phase: 09-hardening-and-uat
plan: "08"
status: complete-with-handoff
completed: 2026-11-19
commits: [1569e901, 3698700d]
requirements: [QA-01, QA-02, QA-03, QA-04, QA-05]
---

# 09-08 Summary: the milestone gate

`scripts/lms/run-phase9-gate.mjs` ran 27 commands at `1569e901` (results in `09-EVIDENCE.md`, "Milestone gate").

- **Passed:** CSRM typecheck, unit (8,492), API check and performance (14/14); all six packages; LMS typecheck, lint, unit (1,332), API check, build; LMS journey mode 788/788 per theme, enrol 12/12 per theme, shell 67 (+1 known skip) per theme, real backend 26/26, LMS performance 11/11.
- **Found and fixed:** 5 backend failures from Phase 8 amendment 2 in two never-selected tests (aligned with the approved record; 57/57 on both engines). Playwright loading the Vitest inventory test (now ignored).
- **Not Phase 9's, handed off:** 17 CSRM E2E failures, attributed to the `csrm` workstream's post-gate 17.2 review commits (Phase 9 changed no CSRM code; not proven at the pre-Phase-9 commit). Operator decision D8.
- **Default LMS E2E mode:** 50 journey-fixture specs fail by design outside journey mode; they pass in journey mode.
- **Evidence gaps, stated:** the first run's `summary.json` was overwritten by the `--only` re-run; the per-command results are preserved in the evidence table and the per-command logs. After the fixes, the backend suite was not re-run in full.
