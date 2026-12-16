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

- [x] **Phase 1: Codebase cleanup** - Remove provably unused code, screens, dependencies, schema elements and tests, with evidence for every deletion
- [x] **Phase 2: Security review** - Review the remaining code, starting from the security findings that cleanup wrote down
- [x] **Phase 3: Hardening** - Fix what the security review found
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
**Plans**: 8 plans, one wave each

Plans:
- [x] 01-01-PLAN.md: Baseline, detection harness and candidate list
- [x] 01-02-PLAN.md: LMS web cleanup
- [x] 01-03-PLAN.md: CSRM web cleanup
- [x] 01-04-PLAN.md: Backend cleanup
- [x] 01-05-PLAN.md: Shared packages and root scripts
- [x] 01-06-PLAN.md: Test suite pruning
- [x] 01-07-PLAN.md: Prevent recurrence
- [x] 01-08-PLAN.md: Schema elements (operator gate) and phase close

**Notes**:
- Start condition for execution: both v2.0 milestones are closed, the LMS v2.0 leftovers are done, and no phase in any workstream is executing. `STATE.md` records what is still open.
- The brief's eleven questions were settled on 2026-12-16 (`01-CONTEXT.md`). LMS web goes before CSRM web.
- GitHub isn't running CI jobs because of an account billing or spending limit. The CI half of CLEAN-08 stays unproven until that is fixed.
- Human decisions are needed before any screen, `RISKY` item, contract or schema change (brief section 11).

### Phase 2: Security review
**Goal**: The operator knows the security weaknesses in the code that remains after cleanup, including those that cleanup wrote down
**Depends on**: Phase 1
**Requirements**: SEC-01, SEC-02, SEC-03, SEC-04, SEC-05
**Success Criteria** (what must be TRUE):
  1. `SECURITY_TASK.md` lists every weakness found, each with a CWE, a severity, the code location, how it could be exploited and the change that fixes it.
  2. Every Critical, High and Medium finding was traced from entry point to sink and survived a second reading that looked for a control to disprove it.
  3. Every advisory on the lockfile, and the state of the container images, Terraform providers and GitHub Actions, is recorded with its exposure and the version that fixes it.
  4. Each accepted risk in `docs/security/` was checked, and one that no longer holds is a finding.
  5. `02-COVERAGE.md` says what was read in full, searched or sampled, and what was not reviewed.
  6. No product code changed.
**Plans**: 7 plans, one wave each

Plans:
- [x] 02-01-PLAN.md: Authentication, sessions and the route gate
- [x] 02-02-PLAN.md: Backend, CSRM
- [x] 02-03-PLAN.md: Backend, LMS
- [x] 02-04-PLAN.md: Web applications and shared packages
- [x] 02-05-PLAN.md: Containers, cloud demo, CI, scripts and secrets
- [x] 02-06-PLAN.md: Dependencies and images
- [x] 02-07-PLAN.md: Second reading, accepted risks and phase close

### Phase 3: Hardening
**Goal**: The weaknesses that the security review found are fixed or knowingly accepted
**Depends on**: Phase 2
**Requirements**: HARD-01, HARD-02, HARD-03, HARD-04, HARD-05, HARD-06, HARD-07, HARD-08
**Success Criteria** (what must be TRUE):
  1. Every entry in `SECURITY_TASK.md` is ticked with the commit that fixed it, or has a written acceptance with its reason and re-check trigger.
  2. A stranger can't register the first Strapi administrator, reach SCIM or guess the Keycloak bootstrap password through the Demo edge, shown with the committed edge file in a local container.
  3. `pnpm audit` shows no critical or high advisory that production code reaches, and every remaining one is accepted by name.
  4. A multipart body on a path that takes no file is refused before it is written to disk, and a crafted Word part can't hang the backend.
  5. Sign-in, realm import and provisioning work on the upgraded Keycloak with brute-force protection and a password policy on.
  6. CI pins what it runs and has an audit step, and the accepted-risk records match the code.
  7. The full backend, CSRM E2E and LMS E2E suites have run once on the final code commit.
**Plans**: 8 plans, one wave each

Plans:
- [x] 03-01-PLAN.md: The Demo edge, first administrator and metadata address
- [x] 03-02-PLAN.md: Next.js, sharp and the Node images
- [x] 03-03-PLAN.md: Multipart limits and the Word import
- [x] 03-04-PLAN.md: The Strapi upgrade and overrides
- [x] 03-05-PLAN.md: Keycloak upgrade, lockout and password policy
- [x] 03-06-PLAN.md: The LMS public limiter
- [x] 03-07-PLAN.md: CI pins, permissions and the audit step
- [x] 03-08-PLAN.md: Backend harness cost, accepted risks and phase close

**Notes**:
- Nothing is applied to AWS. The operator's steps are in `infra/demo/README.md`.
- C2 of `docs/agents/test-suite-review-prompt.md` was already in the code. It is unproven on Windows.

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
| 1. Codebase cleanup | 8/8 | Complete; CI half of CLEAN-08 unproven | 2026-12-16 |
| 2. Security review | 7/7 | Complete | 2026-12-16 |
| 3. Hardening | 8/8 | Complete | 2026-12-17 |
| 4. Architecture | 0/TBD | Not started | - |
