# IdamBox Platform Codebase Health

## What This Is

The `platform` workstream looks after the health of the code that the IdamBox applications share and are built from: `apps/backend`, `apps/csrm`, `apps/lms` and `packages/*`. It plans cleanup, security review, hardening and architecture work that crosses applications, and the backend changes that work needs.

`platform` is a platform workstream with no `apps/` folder of its own, and it works under the shared-backend rules in `.planning/PROJECT.md`. Product features stay with the workstream of the application that needs them.

## Core Value

There is less code to maintain, review and reason about, with no change in behaviour.

## Current Milestone: v1.0 Codebase health

**Goal:** Remove what is provably unused, then review, harden and restructure what remains, before the v3.0 UI rebuilds.

**Phases, in order:** 1 Codebase cleanup, 2 Security review, 3 Hardening, 4 Architecture (workplan items 3, 4 and 5).

Phase 1's scope, evidence rules, gates and open questions: `.planning/workstreams/platform/CODEBASE-CLEANUP-BRIEF.md`.

## Requirements

### Validated

None yet.

### Active

v1.0: `.planning/workstreams/platform/milestones/v1.0-REQUIREMENTS.md`. The next milestone writes a new `REQUIREMENTS.md`.

### Out of Scope

- Product features and UI redesign: they belong to the application workstreams and their v3.0 rebuilds.
- `docker/`, `infra/` and the midPoint E2E tools: they belong to `demo` and `iam`. They count as consumers when deciding whether code is dead.
- Editing historical `.planning/` records: they record what was true at the time.

## Constraints

- **Evidence**: no deletion on one signal. Every removal needs a static finding and a second, independent confirmation.
- **Contracts**: a change to a content type, a grant or the API contract needs an approved `docs/contract-gaps/` record first, naming `csrm` and `lms` because their applications read it (and `iam` and `demo` where they do).
- **Shared backend**: one executor on `apps/backend` at a time. Pull in the other workstreams' latest backend changes and re-run the plan check before executing.
- **Validation**: targeted, as `SingleAgentPrompt.md` "Validation scope" sets out.
- **Notices**: when a phase changes shared code, the affected workstreams get a "Shared platform notice" in their `STATE.md`.
- **Owners**: Dylan decides for CSRM, Van for LMS and the backend, and the operator (vanbui) approves contract-gap records.

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| A separate `platform` workstream for cross-application work | The work changes all three apps, so no application workstream fits | Set up 2026-12-16 |
| Four phases: cleanup, security review, hardening, architecture | The workplan's order. Cleanup first leaves less to review | — Pending |
| Cleanup deletes only; merging duplicates waits for Architecture | Shared modules are reshaped once, and cleanup stays low-risk | Decided 2026-12-16 (`01-CONTEXT.md`) |
| Unused schema elements go in Phase 1, after approval | Strapi drops their data at the next boot, so it is cheapest while the Demo data is synthetic | Decided 2026-12-16 |
| No milestone-wide research | The brief covers the codebase, and each phase researches its own unknowns | — Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-12-16 after the Phase 1 discussion*
