# Roadmap: IdamBox Platform Codebase Health

## Milestones

- ✅ **v1.0 Codebase health**: Phases 1–4 (shipped 2026-12-17, override closeout: the CI halves of CLEAN-08, HARD-07 and ARCH-03 wait on a CI run). Detail: [milestones/v1.0-ROADMAP.md](milestones/v1.0-ROADMAP.md). Requirements: [milestones/v1.0-REQUIREMENTS.md](milestones/v1.0-REQUIREMENTS.md). Audit: [milestones/v1.0-MILESTONE-AUDIT.md](milestones/v1.0-MILESTONE-AUDIT.md)

## Phases

<details>
<summary>✅ v1.0 Codebase health (Phases 1–4), shipped 2026-12-17</summary>

- [x] Phase 1: Codebase cleanup (8/8 plans), completed 2026-12-16
- [x] Phase 2: Security review (7/7 plans), completed 2026-12-16
- [x] Phase 3: Hardening (8/8 plans), completed 2026-12-17
- [x] Phase 4: Architecture (12/12 plans), completed 2026-12-17

The phase directories stay in `phases/`, because ADRs 0013 to 0016 and the other workstreams' notices link to them.

</details>

Every phase follows the shared-backend rules in `.planning/PROJECT.md`: pull in the latest backend changes from the other workstreams, re-run the plan check against them, and include in the gate the backend tests the change reaches (`SingleAgentPrompt.md`, "Validation scope").
