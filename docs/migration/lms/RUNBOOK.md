# IdamBox LMS migration runbook

How to run the EdBright → IdamBox LMS migration with GSD, using the input files in this folder. Run every command from the repository root (`git rev-parse --show-toplevel`). Work on whatever branch is checked out (`git branch --show-current`). Don't create or switch branches unless you choose to.

## Workflow recommendation: GSD only (D-08)

- **GSD** plans and executes. We have the full source of both systems, so the job is planned porting and refactoring. That is what GSD's discuss → plan → execute → verify loop does, and CSRM and IAM already run on it here.
- **REA** (reverse-engineer-anything) targets shipped artefacts and running systems. Its own guidance says to skip it for analysing source repositories, so it adds nothing to planning or porting.
- **Optional:** in Phase 9, REA can record the running EdBright app's journeys (`capture_browser_scenario`, then `compare_web_captures` against IdamBox LMS) as parity evidence for UAT. Use it only if you want behavioural parity proof beyond the Playwright journeys.

## Inputs

| File | Use |
|---|---|
| [MIGRATION-BRIEF.md](MIGRATION-BRIEF.md) | The decisions D-01 to D-30 and the go/no-go analysis. **Primary context for every phase.** |
| [PHASES.md](PHASES.md) | The roadmap the roadmapper should adopt |
| [SOURCE-INVENTORY.md](SOURCE-INVENTORY.md) | Source routes, BFF handlers and services, each with its target |
| [CONTENT-TYPE-MAP.md](CONTENT-TYPE-MAP.md) | Content-type targets and record scope |
| [idambox-lms-role-function-api-catalogue.draft.json](idambox-lms-role-function-api-catalogue.draft.json) | Student and Tutor → Function → FunctionAPI (15 Functions, 38 FunctionAPIs) |
| [lms-datamodel.draft.jdl](lms-datamodel.draft.jdl) | JDL terminology to merge in Phase 3 |
| `docs/adr/0007`–`0010` | Proposed ADRs that the phases accept |

## Step 0: Prerequisites (about 1 hour)

1. Node `>=24.19.0 <25` and pnpm 11.24 (root `packageManager`). `pnpm install` must pass.
2. Set `LMS_SOURCE` to your EdBright checkout (original host example: `../src-test/edalas-dylan`). The source is read-only input. Never copy its `node_modules`, `.env*` files or Git history.
3. Commit this folder and ADRs 0007–0010 on the branch you choose.
4. The local Keycloak realm (`docker/keycloak/import/idambox-realm.json`) and the CSRM development setup must be working: `pnpm --dir apps/backend test` and the CSRM E2E tests are green. **This is the baseline the gates compare against.**

## Step 1: Refresh the source codebase map (about 30 minutes)

The source's `.planning/codebase/` map dates from 2026-04-09 and is stale.

1. In a session opened in `$LMS_SOURCE`, run `/gsd-map-codebase`. It writes only to the source's `.planning/codebase/`.
2. Copy the seven resulting files (`ARCHITECTURE`, `CONCERNS`, `CONVENTIONS`, `INTEGRATIONS`, `STACK`, `STRUCTURE`, `TESTING`) into `docs/migration/lms/source-codebase/` in this repository.
3. Reconcile anything new against `SOURCE-INVENTORY.md`.

## Step 2: Create the workstream (about 30 minutes)

```
/gsd-workstreams create lms
/gsd-workstreams switch lms
```

1. Add the `lms` row to the table in `.planning/PROJECT.md` ("GSD Workstreams"): `apps/lms` (IdamBox LMS), `.planning/workstreams/lms/`.
2. Then run `/gsd-new-project --ws lms`. When it asks for context, give it `docs/migration/lms/MIGRATION-BRIEF.md`, and tell it:
   - adopt `PHASES.md` as the v1.0 roadmap;
   - derive the requirements from the catalogue draft and `SOURCE-INVENTORY.md`.
3. Alternatively, run `/gsd-ingest-docs` over `docs/migration/lms/` and `docs/adr/0007`–`0010`, then `/gsd-new-milestone --ws lms`.
4. Check that `.planning/workstreams/lms/ROADMAP.md` has the nine phases, and that each phase carries the standing gate.

## Step 3: Run each phase

For each phase N in order (P3 and P4 may start once P1 has landed, alongside P2):

```
/gsd-discuss-phase N --ws lms
/gsd-plan-phase N --ws lms
/gsd-execute-phase N --ws lms
/gsd-verify-work N --ws lms
/gsd-code-review N --ws lms
```

Phase-specific additions:

| Phase | Addition |
|---|---|
| 1 | Plan 1 ends at a **go/no-go checkpoint**: review `docs/performance/lms-go-no-go.md` before plan 2 runs. If the benchmark shows a regression that the cache cannot remove, stop and revisit D-01. |
| 2 | Screenshot-diff CSRM before and after `packages/design-tokens`. |
| 3, 4 | Approve the contract-gap records at their checkpoints. Pull other workstreams' backend changes before executing (`.planning/PROJECT.md`, "The shared backend"). |
| 5 | `/gsd-ui-phase 5 --ws lms` before planning, to fix the UI-SPEC for both themes. |
| 7 | `/gsd-ai-integration-phase 7 --ws lms` before planning (AI-SPEC: provider, evals from `writing-hw-prompts/`, release gate). Afterwards, `/gsd-eval-review`. |
| 9 | `/gsd-secure-phase`, `/gsd-ui-review`, `/gsd-audit-milestone --ws lms`. Optionally, REA parity capture. |

Give each discuss-phase this prompt:

> Phase N of the IdamBox LMS migration. Decisions are fixed in `docs/migration/lms/MIGRATION-BRIEF.md` (do not reopen D-01..D-30 without flagging it). Scope is `docs/migration/lms/PHASES.md` § Phase N. Source code is at `$LMS_SOURCE` (read-only); targets and dispositions are in `SOURCE-INVENTORY.md` and `CONTENT-TYPE-MAP.md`. Apply `AGENTS.md` rules. The standing gate in `PHASES.md` is part of every plan's verification.

## Estimates

### How the estimates were calibrated

- CSRM v1.0 shipped **19 phases and 170 plans in about 18 weeks** (2026-05-20 to 2026-09-26), about 9–10 plans a week with this setup (`.planning/workstreams/csrm/MILESTONES.md`, git history). The whole repository holds 490 CSRM and IAM plans.
- LMS is a port with a known target, so plans should run a little faster than CSRM's greenfield plans. The platform phases (1–2) are slower, because CSRM gates guard every change.

### Time

| Phase | Plans | Elapsed (working days) |
|---|---|---|
| 0–2. Setup, source map, workstream | — | 1 |
| 1. Platform authorization and go/no-go | 10 | 6–8 |
| 2. Shared packages and job runner | 9 | 5–7 |
| 3. Domain model | 10 | 5–6 (overlaps P2) |
| 4. Endpoints and contract | 9 | 5–6 (overlaps P2 and P5) |
| 5. LMS shell | 7 | 3–4 |
| 6. Student journeys | 14 | 7–9 |
| 7. Tutor journeys and AI marking | 10 | 5–7 |
| 8. Enrolment, exam links, admin authoring | 9 | 4–6 |
| 9. Hardening and UAT | 8 | 4–6 |
| **Total** | **about 86 (75–110)** | **about 9–11 weeks elapsed (8–14)** |

A developer's attention is needed for the checkpoints (go/no-go, contract gaps, UAT): about 1–2 hours on most working days, more during Phases 1 and 9.

### Tokens

These are model-based estimates, not measurements. Most of the volume is cached context that agents re-read.

| Unit | Processed tokens (input + output) |
|---|---|
| One plan (planner, plan-checker, executor, verifier) | about 0.35M (0.25–0.5M) |
| Overhead per phase (discuss, research, pattern map, code review, UAT) | about 1.2M (0.8–2M) |
| Setup (map, workstream, roadmap) | about 2M |
| **Milestone total** | **about 43M (30–65M)** |

- Output tokens are a small fraction of the total, typically under 10%.
- **Recalibrate after Phase 1:** compare its real usage (`/gsd-stats`, or `explain-usage` in a session) against the roughly 4.7M this model predicts, then scale the remaining phases.
- The biggest cost risks:
  - Phase 6, because of the online-test player's complexity.
  - Phase 1 replanning, if the benchmark fails.
  - Test re-runs inside the standing gate. The full backend suite and the full CSRM E2E suite each take one to two hours, so run only the tests and specs a change reaches (`SingleAgentPrompt.md`, "Validation scope"), and keep the full suites for the milestone's close.

## Not covered by this runbook

- Moving data and re-linking identities: a later milestone.
- Dockerfiles, Terraform and deployment.
- Keycloak impersonation.
- Tutor web authoring.
