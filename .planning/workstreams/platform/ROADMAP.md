# Roadmap: IdamBox Platform Codebase Health

## Milestones

- 🚧 **v1.0 Codebase health** - Phases 1-4 (in progress)

## Overview

This milestone reduces and strengthens the code under `apps/backend`, `apps/csrm`, `apps/lms` and `packages/*` before the v3.0 UI rebuilds. Cleanup comes first, so that the later phases review, harden and restructure only code that is still in use.

Phase 1 is scoped by `.planning/workstreams/platform/CODEBASE-CLEANUP-BRIEF.md` and `phases/01-codebase-cleanup/01-CONTEXT.md`, which wins where they differ. Phases 2 to 4 hold their place in the order, and their requirements and success criteria are written when each one is scoped.

Every phase follows the shared-backend rules in `.planning/PROJECT.md`: pull in the latest backend changes from the other workstreams, re-run the plan check against them, and include in the gate the backend tests the change reaches (`SingleAgentPrompt.md`, "Validation scope").

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [ ] **Phase 1: Codebase cleanup** - Remove provably unused code, screens, dependencies, schema elements and tests, with evidence for every deletion
- [ ] **Phase 2: Security review** - Review the remaining code, starting from the security findings that cleanup wrote down
- [ ] **Phase 3: Hardening** - Fix what the security review found
- [ ] **Phase 4: Architecture** - Restructure working code and module boundaries for design reasons

## Phase Details

### Phase 1: Codebase cleanup
**Goal**: A maintainer has less code to maintain, review and reason about in `apps/backend`, `apps/csrm`, `apps/lms` and `packages/*`, with no change in behaviour
**Depends on**: Nothing
**Requirements**: CLEAN-01, CLEAN-02, CLEAN-03, CLEAN-04, CLEAN-06, CLEAN-07, CLEAN-08, CLEAN-09
**Success Criteria** (what must be TRUE):
  1. All three apps build, typecheck, lint and pass the tests their changes reach, every app's `api:check` is clean, the contract guard tests pass, the local stack bootstraps, and the full backend, CSRM E2E and LMS E2E suites have run once on the final commit.
  2. Every deletion is in `01-CANDIDATES.md` with two recorded signals and a verification method, and every removed screen has its owner's recorded decision.
  3. No schema element, catalogue grant or specification entry changed without an approved `docs/contract-gaps/` record, and no endpoint was removed without proof that it has no consumer on any side.
  4. Every pruned test names the test that now protects its behaviour.
  5. A root command and a CI step report new unused code and fail on the issue types promoted to errors, and the brief's metrics table has before and after values.
**Plans**: TBD. The brief's eight plans (section 7) are the starting point, as changed by `01-CONTEXT.md`
**Notes**:
- Start condition for execution: both v2.0 milestones are closed, the LMS v2.0 leftovers are done, and no phase in any workstream is executing. `STATE.md` records what is still open.
- The brief's eleven questions were settled on 2026-12-16 (`01-CONTEXT.md`). LMS web goes before CSRM web.
- GitHub isn't running CI jobs because of an account billing or spending limit. The CI half of CLEAN-08 stays unproven until that is fixed.
- Human decisions are needed before any screen, `RISKY` item, contract or schema change (brief section 11).

### Phase 2: Security review
**Goal**: The operator knows the security weaknesses in the code that remains after cleanup, including those that cleanup wrote down
**Depends on**: Phase 1
**Requirements**: TBD
**Success Criteria**: TBD
**Plans**: TBD

### Phase 3: Hardening
**Goal**: The weaknesses that the security review found are fixed or knowingly accepted
**Depends on**: Phase 2
**Requirements**: TBD
**Success Criteria**: TBD
**Plans**: TBD
**Notes**:
- Takes parts C2 (Windows-only failures, E2E attestation lifetime) and C3 (backend harness speed-up) of `docs/agents/test-suite-review-prompt.md` from Phase 1.

### Phase 4: Architecture
**Goal**: A maintainer finds module boundaries that fit how the applications share code
**Depends on**: Phase 3
**Requirements**: CLEAN-05 (the rest TBD)
**Success Criteria**: TBD
**Plans**: TBD
**Notes**:
- Merges the near-duplicates that Phase 1 reports (CLEAN-05).

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → 4

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Codebase cleanup | 0/TBD | Not started | - |
| 2. Security review | 0/TBD | Not started | - |
| 3. Hardening | 0/TBD | Not started | - |
| 4. Architecture | 0/TBD | Not started | - |
