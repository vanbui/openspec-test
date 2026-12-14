# Roadmap: IdamBox Cyber Risk Manager (CSRM)

## Milestones

- ✅ **v1.0 Controlled Cyber Risk Assessment Workflow**: Phases 1–9 with 06.1–06.10 (shipped to `main` 2026-09-26; closed 2026-09-28, override closeout). Detail: [milestones/v1.0-ROADMAP.md](milestones/v1.0-ROADMAP.md). Requirements: [milestones/v1.0-REQUIREMENTS.md](milestones/v1.0-REQUIREMENTS.md)
- ✅ **v2.0 Assessment Lifecycle and Oversight**: Phases 10–22, 17.1, 17.2 and 19.1 (closed 2026-12-15, override closeout). Detail: [milestones/v2.0-ROADMAP.md](milestones/v2.0-ROADMAP.md). Requirements: [milestones/v2.0-REQUIREMENTS.md](milestones/v2.0-REQUIREMENTS.md). Audit: [milestones/v2.0-MILESTONE-AUDIT.md](milestones/v2.0-MILESTONE-AUDIT.md)

The next milestone is not defined yet. Start it with `/gsd-new-milestone --ws csrm`; phase numbering continues from 23.

## Phases

<details>
<summary>✅ v1.0 Controlled Cyber Risk Assessment Workflow (Phases 1–9) — SHIPPED 2026-09-26</summary>

- [x] Phase 1: Monorepo Foundation and Secure Application Shell (10/10 plans)
- [x] Phase 2: Requestor Risk Assessment Request Workflow (12/12 plans)
- [x] Phase 3: Dynamic Questionnaire Workflow (12/12 plans)
- [x] Phase 4: Assessment Review, Risk Editing, and Release (23/23 plans)
- [x] Phase 5: Risk Register and Mitigation Management (12/12 plans)
- [x] Phase 6: Administration and CSV Imports (11/11 plans)
- [x] Phase 06.1: Requestor and Analyst Revert-to-Draft for Requests and Questionnaires (4/4 plans)
- [x] Phase 06.2: AI-Generated Contextualised Questionnaire (5/5 plans)
- [x] Phase 06.3: Correctness, Search, and Selection (11/11 plans)
- [x] Phase 06.4: Cross-Record Navigation and Interface Consistency (11/11 plans)
- [x] Phase 06.5: Design System Conformance (8/8 plans)
- [x] Phase 06.6: Cross-Surface UI Consistency (8/8 plans)
- [x] Phase 06.7: Real AI Provider Integration for Questionnaire and Assessment Generation (6/6 plans)
- [x] Phase 06.8: Workflow Visibility and Questionnaire Governance (10/10 plans)
- [x] Phase 06.9: Assessment Navigation and Lifecycle Visibility (4/4 plans)
- [ ] Phase 06.10: Local LLM Evaluation and Optimisation — deferred; moved to the backlog (999.1)
- [x] Phase 7: Analyst Dashboard, Reports, and Alerts (9/9 plans)
- [x] Phase 8: Production Integration and Hardening (14/14 plans) — complete except INT-02 (deferred by operator decision)
- [ ] Phase 9: Human-Supervised Agentic Workflows — superseded by v2.0 Phases 12, 15, 16 and 17

</details>

<details>
<summary>✅ v2.0 Assessment Lifecycle and Oversight (Phases 10–22, 17.1, 17.2 and 19.1) — CLOSED 2026-12-15</summary>

Listed by number. They ran in the order 10 to 16, 19, 19.1, 17, 17.1, 17.2, 18, 20, 21, 22.

- [x] Phase 10: Existing-flow gap closure (23/23 plans) — completed 2026-10-03
- [x] Phase 11: Navigation, landing and list clarity (21/21 plans) — completed 2026-10-05
- [x] Phase 12: AI context, suggestions and provenance (19/19 plans) — completed 2026-10-09
- [x] Phase 13: Request pick-up and notes (19/19 plans) — completed 2026-10-10
- [x] Phase 14: Request attachments (17/17 plans) — completed 2026-10-11
- [x] Phase 15: Steerable questionnaire AI (14/14 plans) — completed 2026-10-15
- [x] Phase 16: Risk curation and targeted AI re-runs (15/15 plans) — completed 2026-10-16
- [x] Phase 17: Mitigation response and residual reassessment (19/19 plans) — completed 2026-11-08
- [x] Phase 17.1: Review, peer approval and risk acceptance (INSERTED) (18/18 plans) — completed 2026-11-15
- [x] Phase 17.2: Contest points and rework rounds (INSERTED) (15/15 plans) — completed 2026-11-18
- [x] Phase 18: Risk table and spreadsheet interoperability (19/19 plans) — completed 2026-11-23
- [x] Phase 19: CSV export and import hardening (15/15 plans) — completed 2026-10-18
- [x] Phase 19.1: In-app notification centre (INSERTED) (10/10 plans) — completed 2026-10-26
- [x] Phase 20: Oversight registers and post-release tracking (23/23 plans) — completed 2026-12-03
- [x] Phase 21: Management dashboards and metrics (18/18 plans) — completed 2026-12-05
- [x] Phase 22: Admin role and configurable lists (28/28 plans; verification `human_needed`, 16 UAT checks pending) — completed 2026-12-13

</details>

The phase directories of both milestones stay in `phases/`, because ADRs, `docs/contract-gaps/` records and `apps/csrm/scripts/verify-design-spec-authority.mjs` refer to them there. Pending UAT results go in each phase's `NN-UAT.md`.

## Backlog

### Phase 999.1: Local LLM evaluation and optimisation (BACKLOG)

**Goal:** Evaluate and tune a local model runtime (the operator-approved Ollama `qwen3.5:9b` at `127.0.0.1:11434`) for both generation operations, so request content can stay on the machine. Captured for future planning: moved from v1.0 Phase 06.10 at the v1.0 close (2026-09-28). It needs the operator to define its scope and to provide the runtime on the build host.
**Requirements:** TBD
**Plans:** 0 plans

Plans:
- [ ] TBD (promote with /gsd-review-backlog when ready)

---
*Roadmap created: 2026-08-27; regrouped 2026-09-28 at the v1.0 close and 2026-12-15 at the v2.0 close.*
