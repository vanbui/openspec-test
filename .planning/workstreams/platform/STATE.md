---
gsd_state_version: "1.0"
milestone: v1.0
milestone_name: Codebase health
status: completed
stopped_at: Milestone v1.0 complete
last_updated: "2026-12-17T07:00:08.503Z"
last_activity: 2026-12-17
last_activity_desc: Milestone v1.0 completed and archived
state_head: 329d7f645460c99539a88c35397d62fbfade6ae3
progress:
  total_phases: 4
  completed_phases: 4
  total_plans: 35
  completed_plans: 35
workstream: platform
created: 2026-12-16
current_phase: 4
current_phase_name: Architecture
---

# Project State

## Project Reference

See: `.planning/workstreams/platform/PROJECT.md` (updated 2026-12-16)

**Core value:** There is less code to maintain, review and reason about, with no change in behaviour.
**Current focus:** Planning the next milestone

## Current Position

Phase: Milestone v1.0 complete
Plan: —
Status: Awaiting next milestone
Last activity: 2026-12-17 — Milestone v1.0 completed and archived

## Accumulated Context

**Left open by Phase 4:**
- **LMS owner:** `docs/contract-gaps/lms-admin-429-retry-after.md` asks a question and changes nothing yet.
- The CI half of ARCH-03 (`pnpm boundaries` and the script tests in CI) is unproven until GitHub runs jobs again (D-16).
- The harness speed-up and the performance specs were not timed on a quiet machine. The backend suite took 49 minutes against 1 h 58 min, both with other work beside them.
- CSRM E2E `exports-and-imports.spec.ts:470` on mobile is an intermittent axe contrast failure, seen in Phase 3 too.
- `refs/wip/04-architecture` is a local ref whose commits are all on `platform` now; it can be deleted.

**Validation scope of Phase 4 (`phases/04-architecture/04-VALIDATION.md`):** full runs, once on the final code (D-16): the backend suite on SQLite, every backend file with PostgreSQL variants on PostgreSQL 16, the CSRM E2E suite and the five LMS E2E parts, and the showcase check for the personas (all four pass). Targeted runs: each plan's tests, typecheck and lint of every changed package, both web unit suites, both production builds, the boundary, unused-code and audit checks. Not run: CI, and timing on a quiet machine. E4 and E5 landed after the E2E run and change no code that runs.

**Left open by Phase 3:**
- The Demo needs a deploy and a `reset` before the fixes apply there. Until then, check that the running Demo has a Strapi administrator.
- The audit step and the pinned actions have not run on GitHub (HARD-07).
- C3 of `docs/agents/test-suite-review-prompt.md` is deferred. Its preconditions hold now.

**Left open by Phase 1:**
- The CI half of CLEAN-08 is unproven until GitHub runs jobs again (D-16).
- Before any deployment, run the three counts in `docs/contract-gaps/platform-phase-01-unused-schema-elements.md` on each database that must be kept. The next backend start drops those columns.
- `phases/01-codebase-cleanup/01-CANDIDATES.md`, "Handed on", lists what csrm, lms and iam take over.

### Roadmap Evolution

- Phase 1 added: Codebase cleanup (2026-12-16), from `CODEBASE-CLEANUP-BRIEF.md`

### Decisions

The brief's eleven open questions were settled on 2026-12-16. See `phases/01-codebase-cleanup/01-CONTEXT.md` (D-01 to D-17).

Phase 4: `phases/04-architecture/04-CONTEXT.md` (D-01 to D-17) and `04-CANDIDATES.md`. On 2026-12-17 Van approved the A6 list for Dylan (04-09) and accepted E4 (the SCIM context type in the identity layer) and E5 (`utils/` as the base layer, ADR 0013).

### Pending Todos

None yet.

### Blockers/Concerns

- **Operator action:** GitHub isn't running CI jobs because of an account billing or spending limit (D-16).
- **Operator action:** check that the running Demo has a Strapi administrator. If it has none, anyone can register the first one (`SECURITY_TASK.md`, High).

## Session Continuity

Last session: 2026-12-17
Stopped at: Milestone v1.0 complete (`MILESTONES.md`, `milestones/`)
Resume file: none

Next: `/gsd-new-milestone --ws platform`

## Operator Next Steps

- Start the next milestone with `/gsd-new-milestone --ws platform`.
- One green CI run closes CLEAN-08, HARD-07 and ARCH-03.
