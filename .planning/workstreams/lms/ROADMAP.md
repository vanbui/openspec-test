# Roadmap: IdamBox LMS

## Standing gate (every phase, D-21)

Every phase below ends with this gate in addition to its own success criteria (`docs/migration/lms/PHASES.md`). It is part of every plan's verification.

From 2026-11-11 the gate is checked with targeted validation (`SingleAgentPrompt.md`, "Validation scope"): the tests a phase's changes reach, not every suite in full. Phases and plans completed before that date ran it in full, and their records stand as written. Where a remaining phase's own "Standing gate" line names CSRM's unit and E2E tests or the performance spec, read it the same way. The full backend suite, the full CSRM E2E suite and the full performance spec run once, as Phase 9's exit evidence, or when the operator asks.

- The backend tests the phase's changes reach pass, including CSRM's authorization-matrix test whenever routes, policies, grants, the role-function catalogue or a content type's permissions change.
- `apps/csrm` passes its typecheck, and the unit tests and E2E specs covering what the phase's changes reach in CSRM pass unchanged.
- Any phase that changes shared backend code on a path the CSRM Phase 8 performance spec measures (`docs/performance/phase-08-baseline.md`) re-runs that spec with no budget breach.
- Any content-type or shared-contract change has a `docs/contract-gaps/` record naming `csrm` and `lms`, approved at a checkpoint.

Run gate commands from the repository root (`git rev-parse --show-toplevel`). When a plan does not touch shared code, run the CSRM E2E tests once per phase rather than once per plan (`docs/migration/lms/RUNBOOK.md`, "Tokens").

## Overview

Milestone v1.0 moves the EdBright Portal learning management application into this monorepo as IdamBox LMS: `apps/lms` (Next.js) plus `lms-*` content types in the shared Strapi at `apps/backend`. It starts with the platform. Grant loading becomes app-scoped and cached, and a benchmark decides go/no-go before any LMS work (Phase 1). Shared web packages and a platform job runner follow, with CSRM moved onto them unchanged (Phase 2). Once Phase 1 has landed, the LMS domain model and its Strapi endpoints can be built alongside Phase 2 (Phases 3 and 4). `apps/lms` then gets its shell, the Student journeys, the Tutor journeys with advisory AI marking, and enrolment, exam links and admin authoring (Phases 5 to 8). Hardening and UAT close the milestone (Phase 9). CSRM's suites and performance baseline are the exit gate of every phase.

## Milestones

- 🚧 **v1.0 LMS Migration** — Phases 1–9 (planned 2026-10-20; Phase 1 complete 2026-10-22, Phase 2 complete 2026-10-25, Phase 3 complete 2026-11-06, Phase 4 complete 2026-11-09, Phase 5 complete 2026-11-12)

## v1.0 — LMS Migration

**Milestone goal:** A Student sees only their own classes and work, and never sees a mark until a Tutor publishes it, while adding LMS costs CSRM nothing in speed or behaviour (`.planning/workstreams/lms/PROJECT.md`, "Core Value").

**Sources:**
- `docs/migration/lms/PHASES.md`: the nine phases, their order, names, scope and plan estimates, adopted as written.
- `docs/migration/lms/MIGRATION-BRIEF.md`: decisions D-01 to D-30 and the go/no-go analysis. Do not reopen a decision without flagging it.
- `docs/migration/lms/RUNBOOK.md`: the per-phase workflow and the phase-specific additions ("Step 3").
- `.planning/workstreams/lms/REQUIREMENTS.md`: 68 v1 requirements, each mapped to exactly one phase by category (PLAT → 1, PKG → 2, DOM → 3, API → 4, SHELL → 5, STU → 6, TUT → 7, ENR → 8, QA → 9).

**Adopted as written.** The developer chose `PHASES.md` as this roadmap (RUNBOOK.md, Step 2; D-22). The shared configuration's fine granularity is not applied: no phase is re-derived, split or merged. `PHASES.md` states an explicit goal only for Phase 1; the goals of Phases 2 to 9 restate each phase's `PHASES.md` scope as an outcome. Plan counts are `PHASES.md` estimates (about 86 in total, range 75–110); `/gsd-plan-phase` sets the real counts.

**Execution order:**

```
P1 ──► P2 ──► P5 ──► P6 ──► P7 ──► P8 ──► P9
  └──► P3 ──► P4 ──┘ (P3/P4 may overlap P2)
```

Phase 1 lands before any LMS feature work (D-01). Phases 3 and 4 may start once Phase 1 has landed, alongside Phase 2 (D-22). Phase 5 waits for both Phase 2 (the packages) and Phase 4 (the LMS contract). Phases 5 to 9 then run in order.

**Rules every phase follows** (`.planning/PROJECT.md`, "GSD Workstreams", and this workstream's constraints):
- The standing gate above applies to every phase.
- Before executing a phase that touches `apps/backend`, pull in the other workstreams' latest backend changes and re-run the plan check against them.
- Shared backend code (policies, middlewares, bootstrap, the role-function catalogue, the OpenAPI contract in `docs/references/specification.json`) stays backward compatible for CSRM.
- The source at `$LMS_SOURCE` is read-only input. Never copy its `node_modules`, `.env*` files or Git history.
- `AGENTS.md` applies in full. Strapi is the only production API: no BFF facade, no raw `fetch` in page components, no static `STRAPI_API_TOKEN`.
- Paths are repository-relative and no branch is named (`.planning/PROJECT.md`, "Portable briefs and prompts").

**Running a phase** (RUNBOOK.md, "Step 3"):

```
/gsd-discuss-phase N --ws lms
/gsd-plan-phase N --ws lms
/gsd-execute-phase N --ws lms
/gsd-verify-work N --ws lms
/gsd-code-review N --ws lms
```

Each discuss-phase gets the RUNBOOK.md "Step 3" prompt. Each phase below lists its phase-specific additions.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): planned milestone work
- Decimal phases (2.1, 2.2): urgent insertions (marked with INSERTED)

- [x] **Phase 1: Platform authorization and the go/no-go gate** - A second application's grants cost CSRM nothing, and the go/no-go is decided on measurement before any LMS work
- [x] **Phase 2: Shared platform packages and the job runner** - CSRM moves onto shared web-auth, Strapi-client and design-token packages, and a platform job runner replaces the Keycloak-sync outbox
- [x] **Phase 3: LMS domain model** - The `lms-*` content types on JDL terminology, Student and Tutor seeded, and the `lms-record-scope` policy
- [x] **Phase 4: LMS endpoints and the OpenAPI contract** - Every `/api/v1/lms/*` operation in the shared spec with FunctionAPI and record-scope enforcement, replacing the 38 BFF handlers
- [x] **Phase 5: `apps/lms` shell** - Keycloak sign-in, the swappable EdBright and BProton themes, access-driven navigation and the first Server Component pages
- [x] **Phase 6: Student journeys** - Homework, online tests, practice, progress, materials, recordings and announcements for Students
- [ ] **Phase 7: Tutor journeys and AI marking** - The marking queue and workspace, advisory AI feedback on the job runner, and publish as the only release
- [ ] **Phase 8: Enrolment, exam links and admin authoring** - Public enrolment and approval, exam-attempt tokens, and Strapi admin authoring only when LMS is enabled
- [ ] **Phase 9: Hardening and UAT** - Playwright journeys, the axe sweep, the LMS performance baseline, the security review, UI review, UAT and the milestone audit

## Phase Details

### Phase 1: Platform authorization and the go/no-go gate

**Goal**: A second application's grants cost CSRM nothing, and the go/no-go is decided on measurement.
**Depends on**: Nothing (first phase). No LMS feature phase starts before it lands (D-01).
**Requirements**: PLAT-01, PLAT-02, PLAT-03, PLAT-04, PLAT-05, PLAT-06, PLAT-07, PLAT-08, PLAT-09, PLAT-10
**Decisions**: D-01, D-02, D-03, D-04, D-05, D-06
**ADR**: 0007 (app-scoped grants and grant cache) → Accepted
**Success Criteria** (what must be TRUE):
  1. `docs/performance/lms-go-no-go.md` records the plan 1 benchmark against a synthetic catalogue (50 extra content types, 500 FunctionAPIs, a user holding roles in two applications): boot time, admin build time, memory, `loadEffectiveGrants` p50/p95, three CSRM API calls and the re-run Phase 8 web baseline. A developer's go/no-go decision is recorded there before plan 2 runs.
  2. With `IDAMBOX_APP_LMS_ENABLED` off, a call to an LMS route is refused by `global::idambox-app-enabled`, while CSRM routes behave as before under `IDAMBOX_APP_CSRM_ENABLED` and the deprecated `csrmAppIsEnabled` alias. The ADR 0007 notes record what Strapi 5.51 schema sync does to the tables of a content type that is no longer registered.
  3. CSRM access is unchanged after Requestor becomes `birthright: true, application: csrm` and authorisation splits into the `global::idambox-function-api` gate plus `csrm-record-scope`: CSRM's authorization-matrix test passes unchanged, a protected call loads only the route application's Functions (the caller's explicit Roles there plus its birthright Role), and saving a second birthright Role for one Application is refused.
  4. Strapi accepts access tokens for every audience in `KEYCLOAK_TOKEN_CLIENT_IDS`; a token from the development realm's `idambox-lms` client is refused on a CSRM route, and a CSRM token is refused on an LMS route. `current_user/effective_access?application=lms` returns only the caller's LMS access.
  5. Effective grants are cached per user and application (60 s TTL, memoised within a request) and invalidated by Role, Function, FunctionApi and IdamBox User changes; a disabled account is refused on every node at once through `grantsGeneration`. The step 10 re-measure shows no CSRM budget breach and fewer grant-loading round trips per call than step 1, and ADR 0007 is Accepted.

**Scope** (`PHASES.md` § Phase 1, as written):
  1. **Benchmark first.** Seed a synthetic catalogue (50 extra content types, 500 FunctionAPIs, a user holding roles in two applications). Record boot time, admin build time, memory, and the p50/p95 of `loadEffectiveGrants` and of three CSRM API calls. Re-run the Phase 8 web baseline. Write `docs/performance/lms-go-no-go.md`. **Stop for a go/no-go checkpoint.**
  2. Confirm what Strapi 5.51 schema sync does to the tables of a content type that is no longer registered (D-02, D-15). Record the finding in the ADR 0007 notes.
  3. Normalise the flags: `IDAMBOX_APP_<APP>_ENABLED`, `csrmAppIsEnabled` as an alias, and a generic `global::idambox-app-enabled` policy with `{ application }` config.
  4. Add `Role.application` and `Role.birthright` (contract gap, JDL change), plus the one-birthright-per-application lifecycle check. Migrate Requestor to `birthright: true, application: csrm`.
  5. Make grant loading app-scoped: `loadEffectiveGrants(strapi, identity, applicationSlug)` populates only Functions whose `application.slug` matches, plus that application's birthright role.
  6. Add the grant cache: LRU with a 60 s TTL, memoisation within a request, lifecycle invalidation, and a `grantsGeneration` counter bumped by account disable.
  7. Split the policy: a `global::idambox-function-api` grant gate plus `csrm-record-scope`. CSRM routes keep their behaviour, proven by the authorization matrix.
  8. Accept several token audiences (`KEYCLOAK_TOKEN_CLIENT_IDS`), map `azp` to an application, and refuse calls across applications. Add the `idambox-lms` client to `docker/keycloak/import/idambox-realm.json`.
  9. Make `current_user/effective_access` application-aware (`?application=lms`).
  10. Re-measure against step 1. **Exit:** no CSRM budget breach, and fewer grant-loading round trips per call than at step 1.

**Standing gate**: applies (D-21). This phase changes shared backend code (policies, bootstrap, token verification), so the CSRM Phase 8 performance spec re-run is part of its exit. The Role change (`application`, `birthright`) needs an approved contract-gap record naming `csrm` and `lms` and a JDL change.
**Phase-specific additions** (RUNBOOK.md, "Step 3"): Plan 1 ends at a **go/no-go checkpoint**: review `docs/performance/lms-go-no-go.md` before plan 2 runs. If the benchmark shows a regression that the cache cannot remove, stop and revisit D-01. After the phase, compare its real token use (`/gsd-stats`) with the roughly 4.7M the RUNBOOK predicts and scale the remaining phases (RUNBOOK.md, "Tokens").
**Plans**: 21 plans in 21 sequential waves (revised 2026-10-21 to cover the approved contract batch: 01-05 split into 01-05..01-05i, 01-07b and 01-09b added); 21 of 21 complete (01-01 to 01-08 on 2026-10-21; 01-09 to 01-11 on 2026-10-22). ADR 0007 Accepted 2026-10-22 by operator decision A, with the cold-miss latency recorded as an accepted limit.

**Wave 1 — Executable now; ends at explicit GO checkpoint.**

- [x] [01-01-PLAN.md](phases/01-platform-authorization-and-the-go-no-go-gate/01-01-PLAN.md) — Build the benchmark harness and obtain the measured go/no-go decision.

**Wave 2 — Blocked on 01-01 completion and explicit GO; ends at whole-batch contract approval.**

- [x] [01-02-PLAN.md](phases/01-platform-authorization-and-the-go-no-go-gate/01-02-PLAN.md) — Prepare and obtain approval for the whole shared-contract gap batch.

**Wave 3 — Blocked on 01-02 completion, explicit GO and whole-batch contract approval.**

- [x] [01-03-PLAN.md](phases/01-platform-authorization-and-the-go-no-go-gate/01-03-PLAN.md) — Step 2: probe schema sync in disposable state.

**Wave 4 — Blocked on 01-03 completion, explicit GO and whole-batch contract approval.**

- [x] [01-04-PLAN.md](phases/01-platform-authorization-and-the-go-no-go-gate/01-04-PLAN.md) — Step 3: normalize application flags without unregistering content types.

**Wave 5 — Blocked on 01-04 completion, explicit GO and whole-batch contract approval.**

- [x] [01-05-PLAN.md](phases/01-platform-authorization-and-the-go-no-go-gate/01-05-PLAN.md) — Step 4a: prepare tested slug migration without activating it.
- [x] [01-05b-PLAN.md](phases/01-platform-authorization-and-the-go-no-go-gate/01-05b-PLAN.md) — Step 4: prepare Application-slug fixtures with unchanged active semantics.
- [x] [01-05c-PLAN.md](phases/01-platform-authorization-and-the-go-no-go-gate/01-05c-PLAN.md) — Step 4: prepare Application-slug fixtures with unchanged active semantics.
- [x] [01-05d-PLAN.md](phases/01-platform-authorization-and-the-go-no-go-gate/01-05d-PLAN.md) — Step 4: prepare Application-slug fixtures with unchanged active semantics.
- [x] [01-05e-PLAN.md](phases/01-platform-authorization-and-the-go-no-go-gate/01-05e-PLAN.md) — Step 4: atomically activate canonical slugs with all IAM consumers.
- [x] [01-05f-PLAN.md](phases/01-platform-authorization-and-the-go-no-go-gate/01-05f-PLAN.md) — Step 4: prepare approved catalogue ownership metadata.
- [x] [01-05g-PLAN.md](phases/01-platform-authorization-and-the-go-no-go-gate/01-05g-PLAN.md) — Step 4: prepare transaction invariants and disposable ownership migration.
- [x] [01-05h-PLAN.md](phases/01-platform-authorization-and-the-go-no-go-gate/01-05h-PLAN.md) — Step 4: atomically activate approved schemas, migration and guards.
- [x] [01-05i-PLAN.md](phases/01-platform-authorization-and-the-go-no-go-gate/01-05i-PLAN.md) — Step 4: prove PostgreSQL birthright concurrency with explicit availability.

**Wave 6 — Blocked on 01-05 completion, explicit GO and whole-batch contract approval.**

- [x] [01-06-PLAN.md](phases/01-platform-authorization-and-the-go-no-go-gate/01-06-PLAN.md) — Step 5: scope grant loading before nested population.

**Wave 7 — Blocked on 01-06 completion, explicit GO and whole-batch contract approval.**

- [x] [01-07-PLAN.md](phases/01-platform-authorization-and-the-go-no-go-gate/01-07-PLAN.md) — Step 6: cache grants and enforce authoritative cross-node disable.
- [x] [01-07b-PLAN.md](phases/01-platform-authorization-and-the-go-no-go-gate/01-07b-PLAN.md) — Step 6: record atomic disable and cache evidence in the existing ADRs.

**Wave 8 — Blocked on 01-07 completion, explicit GO and whole-batch contract approval.**

- [x] [01-08-PLAN.md](phases/01-platform-authorization-and-the-go-no-go-gate/01-08-PLAN.md) — Step 7: split generic grants from complete CSRM record scope.

**Wave 9 — Blocked on 01-08 completion, explicit GO and whole-batch contract approval.**

- [x] [01-09-PLAN.md](phases/01-platform-authorization-and-the-go-no-go-gate/01-09-PLAN.md) — Step 8: verify multiple audiences and bind clients to applications.
- [x] [01-09b-PLAN.md](phases/01-platform-authorization-and-the-go-no-go-gate/01-09b-PLAN.md) — Step 8: align local realm and audience configuration documentation.

**Wave 10 — Blocked on 01-09 completion, explicit GO and whole-batch contract approval.**

- [x] [01-10-PLAN.md](phases/01-platform-authorization-and-the-go-no-go-gate/01-10-PLAN.md) — Step 9: add application-aware access on the existing public boundary.

**Wave 11 — Blocked on 01-10 completion, explicit GO and whole-batch contract approval.**

- [x] [01-11-PLAN.md](phases/01-platform-authorization-and-the-go-no-go-gate/01-11-PLAN.md) — Step 10: remeasure, pass the standing gate and accept ADR 0007.

Cross-cutting constraints: every plan carries the standing gate; shared-backend implementation requires fresh unchanged web performance evidence. GO never supplies contract approval. Pending checkpoints stop unattended continuation. All changes preserve CSRM behavior and IAM identity protections.

### Phase 2: Shared platform packages and the job runner

**Goal**: CSRM and IdamBox LMS share one implementation of web sign-in, Strapi transport, design tokens, background jobs, mail and private files, with CSRM moved onto them unchanged.
**Depends on**: Phase 1
**Requirements**: PKG-01, PKG-02, PKG-03, PKG-04, PKG-05, PKG-06, PKG-07, PKG-08
**Decisions**: D-09, D-10, D-12, D-13, D-19
**ADR**: 0008 (platform job runner instead of pg-boss) and 0009 (swappable design tokens) → Accepted
**Success Criteria** (what must be TRUE):
  1. Packages under `packages/*` build with the shared TypeScript and ESLint configuration, and CSRM signs in through `packages/web-auth` and calls Strapi through `packages/strapi-client` (server-only, forwarding the user's access token) with its typecheck, unit and E2E tests passing unchanged.
  2. CSRM reads its semantic tokens from `packages/design-tokens` and its before/after screenshot diff shows no change; the same token names render the EdBright palette under `data-theme="edbright"`, and the package's lint rule flags a raw palette class or hex value. ADR 0009 is Accepted.
  3. A typed job on the `idambox-job` runner runs in process with lease, attempts, backoff and dedupe key; a job that keeps failing lands in dead-letter; a job type whose application is disabled does not run.
  4. Keycloak sync runs on the job runner instead of `keycloak-sync-outbox`, with its existing tests passing, and ADR 0008 is Accepted.
  5. An application other than CSRM can send mail through the one platform mailer (Resend-compatible provider) and store and deliver a private file through the generalised attachment storage (local in development, private S3 in production), while CSRM's mail and attachments keep working.

**Scope** (`PHASES.md` § Phase 2, as written):
  1. Add `packages/*` to `pnpm-workspace.yaml` and set up the shared tsconfig and eslint for packages.
  2. `packages/web-auth`: extract Auth.js with Keycloak, session refresh and the `proxy.ts` helpers from `apps/csrm/src/lib/auth`. CSRM consumes the package.
  3. `packages/strapi-client`: extract `apps/csrm/src/lib/api/transport` (server-only openapi-fetch, token forwarding). It is parameterised by the generated schema per application. CSRM consumes the package.
  4. `packages/design-tokens`: semantic token CSS for the `bproton` theme (CSRM's current values) and the `edbright` theme (from `$LMS_SOURCE/apps/web/src/app/globals.css`), the `data-theme` switch, and a lint rule that bans raw palette classes and hex values. CSRM consumes the package and its visual output is unchanged (screenshot diff).
  5. Platform job runner: an `idambox-job` content type plus a worker library (lease, attempts, backoff, dead-letter, dedupe key, per-type handlers, gated by application flag).
  6. Move Keycloak sync from `keycloak-sync-outbox` onto the job runner, keeping its tests.
  7. Platform mailer: extract the existing mail sending into one service with a Resend-compatible provider.
  8. Private-file delivery: generalise the CSRM attachment storage (`register-attachment-storage`) so another application can use local or S3 storage.
  9. Bring the CSRM gates back to green.

**Standing gate**: applies (D-21). This phase changes shared backend code (the job runner, Keycloak sync, the mailer, attachment storage) and CSRM's web code, so the CSRM Phase 8 performance spec re-run is part of its exit. The `idambox-job` content type needs an approved contract-gap record naming `csrm` and `lms`.
**Phase-specific additions** (RUNBOOK.md, "Step 3"): Screenshot-diff CSRM before and after `packages/design-tokens`.
**Plans**: 18 plans in 15 waves; 0 complete. Planning verified 2026-10-22. Plan 02-01 is executable preparation only and ends at actual whole-batch operator approval.


**Wave dependencies**

**Wave 1 — approval-batch preparation; ends at operator checkpoint.**

- [x] [02-01-PLAN.md](phases/02-shared-platform-packages-and-the-job-runner/02-01-PLAN.md) — Prepare the complete contract-gap batch and stop for approval.

**Wave 2 — blocked on 02-01 completion and actual 02-01 approval.**

- [x] [02-02-PLAN.md](phases/02-shared-platform-packages-and-the-job-runner/02-02-PLAN.md) — Freeze the CSRM visual matrix and capture its baseline.
- [x] [02-03-PLAN.md](phases/02-shared-platform-packages-and-the-job-runner/02-03-PLAN.md) — Enable shared packages and strict reusable configuration.

**Wave 3 — blocked on 02-03 completion and actual 02-01 approval.**

- [x] [02-04-PLAN.md](phases/02-shared-platform-packages-and-the-job-runner/02-04-PLAN.md) — Extract configured authentication and refresh behavior.

**Wave 4 — blocked on 02-04 completion and actual 02-01 approval.**

- [x] [02-05-PLAN.md](phases/02-shared-platform-packages-and-the-job-runner/02-05-PLAN.md) — Move CSRM onto shared auth and proxy helpers.

**Wave 5 — blocked on 02-05 completion and actual 02-01 approval.**

- [x] [02-06-PLAN.md](phases/02-shared-platform-packages-and-the-job-runner/02-06-PLAN.md) — Extract the generic server-only typed Strapi client.

**Wave 6 — blocked on 02-02, 02-06 completion and actual 02-01 approval.**

- [x] [02-07-PLAN.md](phases/02-shared-platform-packages-and-the-job-runner/02-07-PLAN.md) — Implement the approved LMS outer identity seam and security contract.
- [x] [02-08-PLAN.md](phases/02-shared-platform-packages-and-the-job-runner/02-08-PLAN.md) — Extract scoped themes with unchanged CSRM visual output.

**Wave 7 — blocked on 02-07, 02-08 completion and actual 02-01 approval.**

- [x] [02-09-PLAN.md](phases/02-shared-platform-packages-and-the-job-runner/02-09-PLAN.md) — Enforce semantic styling and prove both themes in isolation.
- [x] [02-10-PLAN.md](phases/02-shared-platform-packages-and-the-job-runner/02-10-PLAN.md) — Add the approved job collection and physical invariants.

**Wave 8 — blocked on 02-10 completion and actual 02-01 approval.**

- [x] [02-11-PLAN.md](phases/02-shared-platform-packages-and-the-job-runner/02-11-PLAN.md) — Implement atomic scoped enqueue and ownership-fenced transitions.

**Wave 9 — blocked on 02-11 completion and actual 02-01 approval.**

- [x] [02-12-PLAN.md](phases/02-shared-platform-packages-and-the-job-runner/02-12-PLAN.md) — Dispatch typed jobs with flags, retries and bounded shutdown.

**Wave 10 — blocked on 02-12 completion and actual 02-01 approval.**

- [x] [02-13-PLAN.md](phases/02-shared-platform-packages-and-the-job-runner/02-13-PLAN.md) — Transfer old outbox intent idempotently before dispatch.

**Wave 11 — blocked on 02-13 completion and actual 02-01 approval.**

- [x] [02-14-PLAN.md](phases/02-shared-platform-packages-and-the-job-runner/02-14-PLAN.md) — Activate Keycloak sync on the platform runner with existing guarantees.

**Wave 12 — blocked on 02-14 completion and actual 02-01 approval.**

- [x] [02-15-PLAN.md](phases/02-shared-platform-packages-and-the-job-runner/02-15-PLAN.md) — Provide the common injected transactional mailer.

**Wave 13 — blocked on 02-15 completion and actual 02-01 approval.**

- [x] [02-16-PLAN.md](phases/02-shared-platform-packages-and-the-job-runner/02-16-PLAN.md) — Generalise one private upload provider and compatible configuration.

**Wave 14 — blocked on 02-16 completion and actual 02-01 approval.**

- [x] [02-17-PLAN.md](phases/02-shared-platform-packages-and-the-job-runner/02-17-PLAN.md) — Generalise private delivery with application isolation and legacy reads.

**Wave 15 — blocked on 02-09, 02-17 completion and actual 02-01 approval.**

- [x] [02-18-PLAN.md](phases/02-shared-platform-packages-and-the-job-runner/02-18-PLAN.md) — Close Phase 2 from measured evidence and accept implemented ADRs.

**Cross-cutting constraints:**

- The complete digest-bound approval batch precedes implementation; context, noninteractive execution and Phase 1 GO cannot supply approval. Material contract amendments repeat the checkpoint.
- Every plan names the standing gate. Run targeted checks per task, the full backend suite once per plan, CSRM units with `--maxWorkers=6`, and full CSRM E2E once per shared-code plan; shared-backend plans also require unchanged Phase 8 performance budgets.
- Freeze the visual manifest and preserve actual before screenshots in 02-02 before any token/CSS/font/theme input changes. 02-08 requires an unchanged after comparison before completion or any eventual token commit.
- Executors prepare and statically check harnesses; Docker, Strapi, database integrations, browsers and benchmarks are orchestrator-run. Missing runtime evidence leaves the relevant gate pending.
- Keep tracked Keycloak enablement false, remote providers stubbed, storage local, and the old outbox registered with data intact. Sharing a package/provider never grants record access.
- Leave changes uncommitted for review; use repository-local outputs and read-only `$LMS_SOURCE` inspection.

Planning evidence: [02-PLAN-REVIEW.md](phases/02-shared-platform-packages-and-the-job-runner/02-PLAN-REVIEW.md). ADR acceptance, approval and runtime results remain pending execution.

### Phase 3: LMS domain model

**Goal**: The LMS domain exists in the shared Strapi as `lms-*` content types on JDL terminology, with Student and Tutor seeded and Students' and Tutors' records scoped, and CSRM unaffected.
**Depends on**: Phase 1
**Overlap**: may run alongside Phase 2 once Phase 1 has landed (D-22).
**Requirements**: DOM-01, DOM-02, DOM-03, DOM-04, DOM-05, DOM-06, DOM-07, DOM-08, DOM-09, DOM-10
**Decisions**: D-02, D-07, D-14, D-15, D-16, D-24, D-25, D-26, D-27
**ADR**: 0010 (LMS identity on IdamBox User and Keycloak) → Accepted
**Success Criteria** (what must be TRUE):
  1. `docs/references/idambox-datamodel.jdl` holds the LMS entities from `lms-datamodel.draft.jdl` under an approved contract-gap record naming `csrm` and `lms`, and Strapi boots with every `lms-*` content type registered: academic structure, content, writing, online tests, practice, audit and people (a learner profile 1:1 with IdamBox User, and enrolment).
  2. With `IDAMBOX_SEED_LMS` set, a fresh database holds Application `lms`, Student (birthright), Tutor, the catalogue's 15 Functions and 38 FunctionAPIs, the reference data and KP catalogue, and the D-27 development people with fixed Keycloak subjects (two Students in different classes, a Tutor for one class, and one person who is both Tutor and CSRM Security Analyst). Without the flag, none of it is seeded.
  3. `lms-record-scope` unit tests prove that a Student reaches only their own records and enrolled classes, a Tutor reaches only the classes they are linked to, and a Student never receives `ai*`, `tutor*` or `finalScore` on an unpublished submission.
  4. On Postgres, the index bootstrap creates the LMS indexes a known query needs and a second boot changes nothing; on SQLite it is skipped. LMS lifecycle logic lives in `src/lms/` services, and ADR 0010 is Accepted.

**Scope** (`PHASES.md` § Phase 3, as written):
  1. Merge `lms-datamodel.draft.jdl` into `docs/references/idambox-datamodel.jdl`, and write the contract-gap record.
  2. Content types, academic structure: academic period, subject, level, subject-level, strand, knowledge point, campus, class (students and tutors), module.
  3. Content types, content: announcement, material, class recording, homework video.
  4. Content types, writing: writing homework, criterion, rubric-tier component, writing submission, writing AI settings single type.
  5. Content types, online tests: test, question, passage, option component, attempt, answer, assignment, exam-attempt token.
  6. Content types, practice and audit: question set, question set item, question attempt, event log, learner profile, enrolment.
  7. Move the `idambox-lms-role-function-api-catalogue.draft.json` catalogue into `apps/backend/src/bootstrap/`, seeding Application `lms`, Student (birthright) and Tutor behind `IDAMBOX_SEED_LMS`.
  8. Reference-data and KP catalogue seed, plus the development people (D-27) and fixed Keycloak subjects.
  9. `lms-record-scope` policy: class membership, ownership, and the released-fields filter. Unit tests for it.
  10. The index bootstrap (Postgres only, D-24), and lifecycles moved into `src/lms/` services.

**Standing gate**: applies (D-21). This phase adds content types, seeds and a policy to the shared backend, so the CSRM Phase 8 performance spec re-run is part of its exit. Every content-type change waits for its approved contract-gap record naming `csrm` and `lms`.
**Phase-specific additions** (RUNBOOK.md, "Step 3"): Approve the contract-gap records at their checkpoints. Pull other workstreams' backend changes before executing (`.planning/PROJECT.md`, "The shared backend").
**Plans**: 17 plans in 17 sequential waves; 17 complete (03-01 approved 2026-11-05 by operator vanbui; 03-02 to 03-15 executed 2026-11-05; 03-16 and 03-17 completed 2026-11-06, ADR 0010 Accepted with operator-accepted exceptions D1-D3). Planned 2026-11-04 (plan checker passed after one revision). Plan 03-01 prepares the whole `lms-domain-*` contract-gap batch and ends at the operator approval checkpoint; every later plan runs `verify-phase3-contract-batch.mjs --approved` and `--implementation 03-NN` before its first change. The chain is serial because of the verifier's serial ledger and shared files (each plan names its "Serial edge").

**Wave 1**

- [x] [03-01-PLAN.md](phases/03-lms-domain-model/03-01-PLAN.md) — Prepare the complete Phase 3 contract-gap batch, its digest-bound manifest and its verifier, then stop at the operator approval checkpoint (P3-01..P3-04).

**Wave 2**

- [x] [03-02-PLAN.md](phases/03-lms-domain-model/03-02-PLAN.md) — Prove the Phase 3 architecture end to end on the thinnest academic path: three approved reference schemas registered unconditionally, the LMS registrar delegating to a `src/lms/` rule, boot wiring, cross-engine unique keys, and the merged JDL (DOM-01, DOM-02, DOM-10).

**Wave 3**

- [x] [03-03-PLAN.md](phases/03-lms-domain-model/03-03-PLAN.md) — Complete the academic reference structure: academic periods, campuses, strands and knowledge points, with their identity rules and cross-engine keys (DOM-02, DOM-10).

**Wave 4**

- [x] [03-04-PLAN.md](phases/03-lms-domain-model/03-04-PLAN.md) — Add classes (with separate Student and Tutor relations to IdamBox User) and modules, and close the required-relation and inverse-unlink holes with an effective-relation resolver (DOM-02, P3-06, P3-09).

**Wave 5**

- [x] [03-05-PLAN.md](phases/03-lms-domain-model/03-05-PLAN.md) — Register the class content types (announcements, materials, class recordings, homework videos) with private media and their module and class parents (DOM-03).

**Wave 6**

- [x] [03-06-PLAN.md](phases/03-lms-domain-model/03-06-PLAN.md) — Register the writing domain (homework, criterion with rubric tiers, submission, AI settings) with a server-side release-state guard that refuses every release write in this phase (DOM-04, P3-08, P3-15).

**Wave 7**

- [x] [03-07-PLAN.md](phases/03-lms-domain-model/03-07-PLAN.md) — Register the online-test content model (tests, passages, questions and options) with its storage custom fields and authoring invariants (DOM-05, P3-08).

**Wave 8**

- [x] [03-08-PLAN.md](phases/03-lms-domain-model/03-08-PLAN.md) — Register online-test attempts, answers, assignments and exam-attempt tokens with server-derived pair keys that hold under concurrency on both engines, and with the token table closed to writes until its issuer exists (DOM-05, P3-09, P3-15).

**Wave 9**

- [x] [03-09-PLAN.md](phases/03-lms-domain-model/03-09-PLAN.md) — Register the practice model (question sets, items, attempts) with owner-chain consistency, race-safe keys and a transactional mastery update that cannot lose or double-apply a Student's progress (DOM-06, P3-09).

**Wave 10**

- [x] [03-10-PLAN.md](phases/03-lms-domain-model/03-10-PLAN.md) — Register the people and audit types (learner profile one-to-one with IdamBox User, enrolment, event log) so learner data never forks identity and audit rows can only be appended (DOM-06, D-16, P3-06, P3-09).

**Wave 11**

- [x] [03-11-PLAN.md](phases/03-lms-domain-model/03-11-PLAN.md) — Seed the LMS capability catalogue (Application lms, Student birthright, Tutor, 15 Functions, 38 FunctionAPIs) idempotently behind exact `IDAMBOX_SEED_LMS=true`, without touching CSRM or IAM grants (DOM-07, P3-10).

**Wave 12**

- [x] [03-12-PLAN.md](phases/03-lms-domain-model/03-12-PLAN.md) — Seed the curated LMS reference data and KP catalogue, and the D-27 development people with fixed Keycloak subjects and two classes, behind the LMS seed flag and the development/test boundary (DOM-08, P3-11, P3-12).

**Wave 13**

- [x] [03-13-PLAN.md](phases/03-lms-domain-model/03-13-PLAN.md) — Implement `lms-record-scope`: trusted admission, a fixed operation registry, membership resolution, collection filters and entity predicates for every LMS resource, separate from grant admission (DOM-09, P3-13, P3-14).

**Wave 14**

- [x] [03-14-PLAN.md](phases/03-lms-domain-model/03-14-PLAN.md) — Implement the safe response projection (release boundary and pre-submit hiding) and prove the whole record scope adversarially against real documents (DOM-09, P3-14, P3-15).

**Wave 15**

- [x] [03-15-PLAN.md](phases/03-lms-domain-model/03-15-PLAN.md) — Create the LMS query indexes a known query needs through one idempotent PostgreSQL-only bootstrap, skipped on SQLite (DOM-10, D-24, P3-16).

**Wave 16**

- [x] [03-16-PLAN.md](phases/03-lms-domain-model/03-16-PLAN.md) — Prove the whole Phase 3 model on a real boot (all types, LMS on and off, seeds on and off, both engines), run the standing gate and the real-type performance remeasure on a quiet host, and put the ADR 0010 decision to the operator (DOM-01..DOM-10, ROADMAP SC1..SC4, P3-17, P3-18).

**Wave 17**

- [x] [03-17-PLAN.md](phases/03-lms-domain-model/03-17-PLAN.md) — Record ADR 0010 as Accepted on the operator's recorded decision and the Phase 3 evidence (DOM-10, P3-18).


### Phase 4: LMS endpoints and the OpenAPI contract

**Goal**: Strapi serves every LMS operation under `/api/v1/lms/*`, in the shared OpenAPI contract, with FunctionAPI and record-scope enforcement replacing all 38 BFF handlers.
**Depends on**: Phase 3
**Overlap**: may run alongside Phase 2 once Phase 1 has landed (D-22). RUNBOOK.md's time table also shows it overlapping Phase 5; the dependency diagram keeps Phase 5 after it.
**Requirements**: API-01, API-02, API-03, API-04, API-05, API-06, API-07, API-08, API-09
**Decisions**: D-10, D-14, D-17, D-19, D-20, D-23
**ADR**: none accepted in this phase (builds on 0007 and 0010)
**Success Criteria** (what must be TRUE):
  1. Every `/api/v1/lms/*` operation is in `docs/references/specification.json`, and the drift check fails when a catalogue FunctionAPI and the spec disagree.
  2. A Student or Tutor can read the classes, modules, announcements and materials of classes they belong to and is refused for any other class; class members can download the class's private files and play its recordings and homework videos through the Vimeo-backed `VideoProvider`.
  3. A Student can draft and submit only their own writing submission and never receives `ai*` or `tutor*` fields before a Tutor publishes, and publish is the only operation that releases a mark. A Student can start, save and submit an online-test attempt graded by `@idambox/online-test-grading` and never receives `isCorrect` before submitting.
  4. A Student can materialise practice sessions, record practice attempts with spaced repetition, and read their own mastery, score trend and subject-level stats; a Tutor can read test score stats and KP cohort only for their own classes.
  5. An anonymous visitor's rate-limited public enrolment creates a pending `lms-enrolment`, and approving it provisions an IdamBox User and learner profile. The authorization-matrix test passes for every LMS operation × {Student, Tutor, the cross-application person, anonymous}.

**Scope** (`PHASES.md` § Phase 4, as written):
  1. Add the `/api/v1/lms/*` operations from `docs/migration/lms/SOURCE-INVENTORY.md` to `docs/references/specification.json`, with a check for drift between catalogue and spec.
  2. Classes, modules, announcements and materials reads, with record scope.
  3. Writing homework and submissions: student draft and submit, Tutor read and edit, and `publish` as the only release.
  4. Online-test attempts: start, save, submit, result, using `@idambox/online-test-grading`. Students never receive `isCorrect` before submitting.
  5. Practice: materialise, practice reads and attempts (spaced repetition).
  6. Progress: mastery, KP cohort, score trend, subject-level stats. Port the aggregation and add indexes.
  7. Public enrolment (rate-limited) and approval provisioning an IdamBox User.
  8. Private file delivery and the `VideoProvider` (Vimeo).
  9. Authorization-matrix rows for every LMS operation × {Student, Tutor, the cross-application person, anonymous}.

**Standing gate**: applies (D-21). This phase changes the shared OpenAPI contract, routes and policies, so the CSRM Phase 8 performance spec re-run is part of its exit. The `specification.json` additions need an approved contract-gap record naming `csrm` and `lms`, and CSRM's `api:check` must stay clean.
**Phase-specific additions** (RUNBOOK.md, "Step 3"): Approve the contract-gap records at their checkpoints. Pull other workstreams' backend changes before executing (`.planning/PROJECT.md`, "The shared backend").
**Context**: Captured unattended 2026-11-06 in `.planning/workstreams/lms/phases/04-lms-endpoints-and-the-openapi-contract/04-CONTEXT.md`; all 23 decisions translated into the verified plans. Plan 04-01 must prepare the complete `lms-` contract-gap batch naming csrm and lms and stop for operator approval before any contract change. No implementation or approval is supplied by context capture.

**Plans**: 17 plans in 17 sequential waves; 17 complete (whole batch approved 2026-11-06 by operator vanbui, amendments 1-14 approved through 2026-11-09; 04-17 standing gate passed 2026-11-09 with no waiver). Independent review passed after two revision rounds on 2026-11-06. `PHASES.md` estimate about 9 was replaced by the concrete decomposition.

**Planning artifacts**: [Plan index](phases/04-lms-endpoints-and-the-openapi-contract/04-PLAN-INDEX.md), [independent review](phases/04-lms-endpoints-and-the-openapi-contract/04-PLAN-CHECK.md), [validation strategy](phases/04-lms-endpoints-and-the-openapi-contract/04-VALIDATION.md).

**Wave 1 — prepare the pending batch; ends at operator approval.**

- [x] [04-01-PLAN.md](phases/04-lms-endpoints-and-the-openapi-contract/04-01-PLAN.md) — Prepare the complete endpoint contract batch and stop for approval.

**Wave 2 *(blocked on Wave 1 completion and approved whole batch)*.**

- [x] [04-02-PLAN.md](phases/04-lms-endpoints-and-the-openapi-contract/04-02-PLAN.md) — Adopt the reviewed shared contract and reconcile grants.

**Wave 3 *(blocked on Wave 2 completion and approved whole batch)*.**

- [x] [04-03-PLAN.md](phases/04-lms-endpoints-and-the-openapi-contract/04-03-PLAN.md) — Serve own profile and scoped classes and modules.

**Wave 4 *(blocked on Wave 3 completion and approved whole batch)*.**

- [x] [04-04-PLAN.md](phases/04-lms-endpoints-and-the-openapi-contract/04-04-PLAN.md) — Serve class announcements and materials.

**Wave 5 *(blocked on Wave 4 completion and approved whole batch)*.**

- [x] [04-05-PLAN.md](phases/04-lms-endpoints-and-the-openapi-contract/04-05-PLAN.md) — Deliver authorized private files and resolve scoped playback.

**Wave 6 *(blocked on Wave 5 completion and approved whole batch)*.**

- [x] [04-06-PLAN.md](phases/04-lms-endpoints-and-the-openapi-contract/04-06-PLAN.md) — Serve writing homework and the Student submission lifecycle.

**Wave 7 *(blocked on Wave 6 completion and approved whole batch)*.**

- [x] [04-07-PLAN.md](phases/04-lms-endpoints-and-the-openapi-contract/04-07-PLAN.md) — Authorize marking, publish-only release, reset and advisory status.

**Wave 8 *(blocked on Wave 7 completion and approved whole batch)*.**

- [x] [04-08-PLAN.md](phases/04-lms-endpoints-and-the-openapi-contract/04-08-PLAN.md) — Port pure grading and freeze persisted attempt interpretation.

**Wave 9 *(blocked on Wave 8 completion and approved whole batch)*.**

- [x] [04-09-PLAN.md](phases/04-lms-endpoints-and-the-openapi-contract/04-09-PLAN.md) — Start and save one owned online-test attempt.

**Wave 10 *(blocked on Wave 9 completion and approved whole batch)*.**

- [x] [04-10-PLAN.md](phases/04-lms-endpoints-and-the-openapi-contract/04-10-PLAN.md) — Grade submission atomically and serve owned result or scoped preview.

**Wave 11 *(blocked on Wave 10 completion and approved whole batch)*.**

- [x] [04-11-PLAN.md](phases/04-lms-endpoints-and-the-openapi-contract/04-11-PLAN.md) — Materialise wrong answers and record idempotent practice.

**Wave 12 *(blocked on Wave 11 completion and approved whole batch)*.**

- [x] [04-12-PLAN.md](phases/04-lms-endpoints-and-the-openapi-contract/04-12-PLAN.md) — Serve own progress and linked-class Tutor aggregates.

**Wave 13 *(blocked on Wave 12 completion and approved whole batch)*.**

- [x] [04-13-PLAN.md](phases/04-lms-endpoints-and-the-openapi-contract/04-13-PLAN.md) — Enforce shared-store public limits and serve selection data.

**Wave 14 *(blocked on Wave 13 completion and approved whole batch)*.**

- [x] [04-14-PLAN.md](phases/04-lms-endpoints-and-the-openapi-contract/04-14-PLAN.md) — Create only bounded pending enrolment leads.

**Wave 15 *(blocked on Wave 14 completion and approved whole batch)*.**

- [x] [04-15-PLAN.md](phases/04-lms-endpoints-and-the-openapi-contract/04-15-PLAN.md) — Approve pending enrolment through admin RBAC and create-only identity.

**Wave 16 *(blocked on Wave 15 completion and approved whole batch)*.**

- [x] [04-16-PLAN.md](phases/04-lms-endpoints-and-the-openapi-contract/04-16-PLAN.md) — Prove every operation, actor and contract projection over HTTP.

**Wave 17 *(blocked on Wave 16 completion and approved whole batch)*.**

- [x] [04-17-PLAN.md](phases/04-lms-endpoints-and-the-openapi-contract/04-17-PLAN.md) — Run the complete standing gate and record fresh evidence.

Cross-cutting constraints: the pending batch authorizes no implementation; every later mutation requires approved exact records, controls, plans and path coverage. Keep source read-only, fixed decisions and existing production boundaries intact. Targeted tests run per task, the full backend suite once per plan, and the complete standing gate once in 04-17, including CSRM typecheck/test/test:e2e/api:check and the unchanged Phase 8 performance spec. Earlier plans remain contingent on final gate success; historical exceptions are not waivers. Both database engines and fresh operation/actor HTTP evidence are required. No automatic execution advance or Git mutations are authorized by this planning record.

### Phase 5: `apps/lms` shell

**Goal**: A Student or Tutor signs in to IdamBox LMS with Keycloak and lands in a themed, responsive and accessible shell whose navigation follows their LMS access.
**Depends on**: Phase 2 and Phase 4
**Requirements**: SHELL-01, SHELL-02, SHELL-03, SHELL-04, SHELL-05, SHELL-06, SHELL-07
**Decisions**: D-09, D-11, D-12, D-25, D-28
**ADR**: none accepted in this phase (builds on 0009)
**Success Criteria** (what must be TRUE):
  1. `apps/lms` builds on Next 16.3.6 and React 19.2.4 with strict TypeScript and shadcn/ui, its typecheck, Vitest and Playwright runs pass on CSRM's configuration, and `api:check` fails when the client generated from the shared spec is stale.
  2. A user signs in to IdamBox LMS with Keycloak through `packages/web-auth` and stays signed in across a refresh; in development, the development identity adapter signs them in.
  3. IdamBox LMS renders in the `edbright` theme with the Linotte font by default and in `bproton` when built with `IDAMBOX_LMS_THEME=bproton`, and a check proves both themes render.
  4. A signed-in user sees navigation built from their LMS effective access, with Student menus only when they have an enrolment (UX only, D-25), and opens the dashboard, their profile (identity fields read-only), My Classes and a class's detail at mobile and desktop widths.
  5. The shell passes axe accessibility and responsive checks.
  6. Before any LMS screen ships, the five EdBright contrast pairs recorded as Phase 2 exceptions meet WCAG 2.2 AA under an approved token change, and the design-tokens fixture's expected EdBright failure list is empty. The pairs are primary foreground on primary, success, warning and destructive text on their backgrounds, and the focus ring on its surface. `$gsd-ui-phase 5` fixes the values in the UI-SPEC (operator decision 3, 2026-10-25, `phases/02-shared-platform-packages-and-the-job-runner/02-OPERATOR-DECISIONS.md`).

**Scope** (`PHASES.md` § Phase 5, as written):
  1. Scaffold `apps/lms` on Next 16.3.6 and React 19.2.4 with strict TypeScript, shadcn/ui, Vitest and Playwright (CSRM's configuration).
  2. Keycloak sign-in through `packages/web-auth`, the development identity adapter, and the `proxy.ts` refresh.
  3. Theme from `packages/design-tokens` (`IDAMBOX_LMS_THEME`), the Linotte font, and a check that both themes render.
  4. App shell: navigation from LMS effective access, Student menus only for enrolled users (D-25), mobile and desktop layouts.
  5. Generate the typed client from the spec (`api:generate` and `api:check`).
  6. Dashboard, profile, My Classes and class detail as RSC.
  7. Accessibility (axe) and responsive checks on the shell.

**Standing gate**: applies (D-21). The phase works in `apps/lms` and the shared packages, which CSRM also consumes, so CSRM's typecheck, unit and E2E tests guard it; a plan that touches shared backend code re-runs the CSRM Phase 8 performance spec.
**Phase-specific additions** (RUNBOOK.md, "Step 3"): Run `/gsd-ui-phase 5 --ws lms` before planning, to fix the UI-SPEC for both themes.
**Plans**: 7 plans (05-01..05-07, serial); 7 complete 2026-11-12 (batch amendments through 17 approved by operator vanbui, 27 observations, integrations 1-4). The 05-07 standing gate was rerun in full on the macOS host (amendment 15); `verify-phase5-contract-batch.mjs --approved` and `verify-phase5-evidence.mjs` both accept with no blockers. UAT 10/10, verification 6/6, code review findings fixed, UI review 16/24 (no blockers), security 19/19 threats closed
**UI hint**: yes

### Phase 6: Student journeys

**Goal**: A Student does their learning work in IdamBox LMS: writing homework, online tests, practice, progress, class materials, recordings and announcements, seeing a mark only once it is published.
**Depends on**: Phase 5
**Requirements**: STU-01, STU-02, STU-03, STU-04, STU-05, STU-06, STU-07, STU-08, STU-09
**Decisions**: D-11, D-14, D-20, D-25
**ADR**: none accepted in this phase
**Success Criteria** (what must be TRUE):
  1. A Student lists their writing homework, opens a homework's detail, writes a submission, saves it as a draft and submits it.
  2. A Student sees a submission's mark and feedback only after a Tutor publishes it; before that, the page shows no mark and the Strapi response carries no `ai*` or `tutor*` fields.
  3. A Student takes an assigned online test with a timer and autosave, submits it, and then views its result and analysis.
  4. A Student runs a practice session for a subject, records their answers, and views their progress, score trend and KP-mastery charts.
  5. A Student views a class's PDF materials, class recordings and homework videos, and reads the announcements targeted at their classes, at mobile and desktop widths.

**Scope** (`PHASES.md` § Phase 6, as written): Homework list and detail, writing editor, submit flow, viewing released marks, the online-test player (timer, autosave, submit, result, analysis), practice sessions, progress and KP-mastery charts, the PDF material viewer, the recording viewer, and announcements. Domain tests are ported per journey (D-20).

**Standing gate**: applies (D-21), with targeted selections under `SingleAgentPrompt.md`, "Validation scope", and the dated amendment in `docs/migration/lms/PHASES.md`. Every plan names its reached checks. Measured CSRM performance specs run only when the changed shared path reaches them; no blanket full-suite run per plan.
**Phase-specific additions** (RUNBOOK.md, "Step 3"): none beyond the standard workflow. RUNBOOK.md names this phase the largest cost risk, because of the online-test player.
**Plans**: 15 plans in 15 serial waves; plan check passed 2026-11-12 after one revision. The estimate of about 14 was refined to keep the renderer, practice and shared-contract work bounded.

**Approval boundary**: Plans 01–09 are executable without approval. Plans 10–15 depend on the single pending record `docs/contract-gaps/lms-student-test-detail.md`; one operator stop covers that complete batch. 06-01 implementation is in the working tree, with both-theme browser verification pending because this host denies loopback binding. This run stopped before 06-02; no plan is marked verified complete.

**Wave 1** *(no earlier Phase 6 plan; approval-free)*
- [x] 06-01-PLAN — Scoped writing homework discovery (complete 2026-11-12)

**Wave 2** *(Wave 1 completion; approval-free)*
- [x] 06-02-PLAN — Acknowledged writing draft and confirmed submission (complete 2026-11-12)

**Wave 3** *(Wave 2 completion; approval-free)*
- [x] 06-03-PLAN — Fresh released writing marks with real server proof (complete 2026-11-12)

**Wave 4** *(Wave 3 completion; approval-free)*
- [x] 06-04-PLAN — Safe mathematical content package and reader (complete 2026-11-12)

**Wave 5** *(Wave 4 completion; approval-free)*
- [x] 06-05-PLAN — Subject practice with acknowledged replay-safe answers (complete 2026-11-12)

**Wave 6** *(Wave 5 completion; approval-free)*
- [x] 06-06-PLAN — Own progress, score trend and KP evidence

**Wave 7** *(Wave 6 completion; approval-free)*
- [x] 06-07-PLAN — Class-targeted announcements

**Wave 8** *(Wave 7 completion; approval-free)*
- [x] 06-08-PLAN — Private bytes and accessible PDF materials

**Wave 9** *(Wave 8 completion; approval-free)*
- [x] 06-09-PLAN — Scoped recording and homework-video playback

**Wave 10** *(Wave 9 completion; pending record must be approved)*
- [x] 06-10-PLAN — Approved test-detail compatibility preparation

**Wave 11** *(Wave 10 completion; pending record must be approved)*
- [x] 06-11-PLAN — Scoped Student test-detail contract and endpoint

**Wave 12** *(Wave 11 completion; pending record must be approved)*
- [x] 06-12-PLAN — Assigned tests and explicit start or resume

**Wave 13** *(Wave 12 completion; pending record must be approved)*
- [x] 06-13-PLAN — Question player, continuous timer and serialized autosave

**Wave 14** *(Wave 13 completion; pending record must be approved)*
- [x] 06-14-PLAN — Acknowledged test submit, result, analysis and practice materialization

**Wave 15** *(Wave 14 completion; pending record must be approved)*
- [x] 06-15-PLAN — Reached Student journey accessibility and evidence closure

**Cross-cutting constraints:**

- P6-23/P6-24/P6-25: exact targeted standing and journey checks, honest counts/skips and reuse only of still-valid evidence.
- Current-caller typed Strapi access, server record authorization and release gates remain authoritative; no browser credentials or frontend REST facade.
- Preserve both build-time themes, semantic tokens, responsive accessible states and fixed D-01..D-30 scope.
- P6-03: every dependent plan refuses to start until the plain record says approved with operator/date; no digest-bound approval machinery.

**UI hint**: yes

### Phase 7: Tutor journeys and AI marking

**Goal**: A Tutor marks writing for their classes with advisory AI assistance and releases a mark only by publishing it.
**Depends on**: Phase 6
**Requirements**: TUT-01, TUT-02, TUT-03, TUT-04, TUT-05
**Decisions**: D-11, D-13, D-14, D-20, D-26
**ADR**: none accepted in this phase (builds on 0008)
**Success Criteria** (what must be TRUE):
  1. A Tutor sees the marking queue and the counts of submissions to mark, for their own classes only.
  2. In the submission workspace, a Tutor edits tutor feedback, corrections, the rubric selection and the final score.
  3. A Tutor requests AI feedback, and a `writing-feedback` job on the platform runner produces it through the CSRM provider layer (three parallel generators, zod-validated output). It appears to the Tutor as an editable suggestion and the Student sees none of it; tests use the deterministic provider and the eval fixtures ported from `writing-hw-prompts/`.
  4. A Tutor publishes a submission's mark, the only path that makes it visible to the Student, and can reset a submission.
  5. A Tutor previews an online test and views its score stats and KP cohort for their classes.

**Scope** (`PHASES.md` § Phase 7, as written): The marking queue and counts, the submission workspace, and AI-assist with a `writing-feedback` job on the platform runner using the CSRM provider layer: three parallel generators, zod-validated output, and a deterministic provider for tests. Also: editing tutor feedback and corrections, the rubric selection, `finalScore`, publish (the server-side release gate) and reset. Online-test score stats and the KP cohort. AI eval fixtures are ported from `writing-hw-prompts/`.

**Standing gate**: applies (D-21). The `writing-feedback` job runs on the shared job runner and reuses the CSRM provider layer; a plan that changes either re-runs the CSRM Phase 8 performance spec, and CSRM's AI tests must pass unchanged.
**Phase-specific additions** (RUNBOOK.md, "Step 3"): Run `/gsd-ai-integration-phase 7 --ws lms` before planning (AI-SPEC: provider, evals from `writing-hw-prompts/`, release gate), and `/gsd-eval-review` afterwards. `workflow.ai_integration_phase` is false in `.planning/config.json`, so both must be run by hand.
**Plans**: 17 plans in 12 execution waves; all 17 executed (07-17 on 2026-11-14; evidence in `phases/07-tutor-journeys-and-ai-marking/07-EVIDENCE.md`). Phase verification, code review and the evaluation review are next. The five 07-07 records were approved by operator vanbui on 2026-11-13 (completion record: Option B).
- [x] 07-01-PLAN.md — Wave 1: Tutor Marking tracer, existing scoped counts and protected shell.
- [x] 07-02-PLAN.md — Wave 2, after 07-01: manual detail/save, exact tiers and memory drafts.
- [x] 07-03-PLAN.md — Wave 3, after 07-02: explicit publish/reset, conflicts, departure and expiry.
- [x] 07-04-PLAN.md — Wave 2, after 07-01: separate Tutor preview, contextual discovery and private media.
- [x] 07-05-PLAN.md — Wave 3, after 07-04: exact score/KP insights and unavailable-name evidence table.
- [x] 07-06-PLAN.md — Wave 1: approval-free synthetic corpus and LMS-local strict schemas.
- [x] 07-07-PLAN.md — Wave 1 (moved from wave 4 by the orchestrator 2026-11-13; it uses no output of 07-01..07-06): prepare all five plain gap records; ends at non-autoapprovable operator approval. Approval-free 07-01..07-06 may run while approval is pending.
- [x] 07-08-PLAN.md — Wave 5, approved queue record: Tutor branch before count/page and additive contract/clients.
- [x] 07-09-PLAN.md — Wave 6, after 07-08/07-03: real queue UI, bounded class/page intent.
- [x] 07-10-PLAN.md — Wave 5, after 07-06/07-07: host pinned dependency provenance/install, backend schemas/context/prompts.
- [x] 07-11-PLAN.md — Wave 6, after 07-10: isolated writing configuration/provider and bounded shared transport.
- [x] 07-12-PLAN.md — Wave 7, after 07-10/07-07: coordinated domain/grant locks, narrow advisory authority and both-engine races.
- [x] 07-13-PLAN.md — Wave 8, after 07-11/07-12: parallel all-or-nothing generation and fully completable handler.
- [x] 07-14-PLAN.md — Wave 9, after 07-13: actual IAM/LMS startup composition, one lifecycle and off-mode matrix.
- [x] 07-15-PLAN.md — Wave 10, after 07-14/07-08: approved successful request, atomic intent/retry/link and both clients.
- [x] 07-16-PLAN.md — Wave 11, after 07-15/07-09: explicit request, five-second safe polling and local confirmed adoption.
- [x] 07-17-PLAN.md — Wave 12, after 07-16/07-05: collected OIDC real-Strapi Tutor journeys, both-theme accessibility and exact evidence.

Cross-cutting plan constraints: D-01..D-30 remain fixed; source is read-only through $LMS_SOURCE. Every approval-dependent plan first refuses unapproved records; only an attributable operator/date unlocks the five plain records prepared in 07-07. No manifests or approval-verifier machinery. Approval-free manual/preview/insights/corpus work does not depend on that checkpoint. No successful request or writing worker consumption precedes coherent completion. Every plan owns its P7-22 changed/reached selection; shared runner/provider plans require unchanged CSRM AI tests and measured Phase 8 performance. 07-14 alone invokes the justified common-bootstrap full-backend exception; 07-17 owns phase-once unchanged CSRM shell E2E. Offline work cannot bind sockets/network; host provenance/install, real HTTP/DB/Playwright/performance remain pending until run. No real providers/Vimeo/Resend/S3, commit/push, automatic execution or next-phase advance is authorized.

**UI hint**: yes

### Phase 8: Enrolment, exam links and admin authoring

**Goal**: People reach IdamBox LMS through public enrolment and exam links, and administrators author online tests in Strapi admin only when LMS is enabled.
**Depends on**: Phase 7
**Requirements**: ENR-01, ENR-02, ENR-03, ENR-04, ENR-05
**Decisions**: D-17, D-18, D-19, D-23
**ADR**: none accepted in this phase (builds on 0002 and 0010)
**Success Criteria** (what must be TRUE):
  1. A visitor who is not signed in submits an enrolment on the public enrolment page, choosing from the public campuses and classes.
  2. An administrator approves a pending enrolment, and the person becomes an IdamBox User who reaches Keycloak through ADR 0002 and holds the Student birthright.
  3. The holder of an exam link sits one test through `exam/[token]` with a Strapi-issued, single-test, short-lived exam-attempt token, and that token opens no other test and no signed-in page.
  4. With LMS enabled, Strapi admin offers online-test authoring, DOCX import, OMR import, test assignments and the `math-markdown` custom field, and their LLM calls go through the CSRM provider layer with model settings from config; with LMS disabled, none of them is registered.

**Scope** (`PHASES.md` § Phase 8, as written): The public enrolment page, the approval workflow, exam-attempt tokens and the `exam/[token]` page, and the Strapi admin extensions (online-test authoring, DOCX import, OMR import, test assignments, the `math-markdown` custom field) registered only when LMS is enabled, with their LLM calls going through the provider layer.

**Standing gate**: applies (D-21). The admin extensions and the public enrolment route are registered in the shared backend, so the CSRM Phase 8 performance spec re-run is part of its exit; any shared-contract change needs an approved contract-gap record naming `csrm` and `lms`.
**Phase-specific additions** (RUNBOOK.md, "Step 3"): none beyond the standard workflow. Pull other workstreams' backend changes before executing, as for every phase that touches `apps/backend`.
**Plans**: 11 plans (08-01..08-11, waves 1-5); 08-01 ends at the contract-gap operator gate
**UI hint**: yes

### Phase 9: Hardening and UAT

**Goal**: IdamBox LMS v1.0 is proven end to end: journeys, accessibility, performance, security and UAT pass, with CSRM unchanged.
**Depends on**: Phase 8
**Requirements**: QA-01, QA-02, QA-03, QA-04, QA-05
**Decisions**: D-08, D-20, D-21
**ADR**: none accepted in this phase (ADRs 0007 to 0010 are Accepted by Phases 1 to 3)
**Success Criteria** (what must be TRUE):
  1. Playwright journeys pass: a Student completes homework, takes a test and sees a released mark; a Tutor AI-assists and publishes; the cross-application person cannot cross applications.
  2. Every LMS page passes the axe accessibility sweep, and an LMS performance baseline is recorded using the CSRM Phase 8 method.
  3. The security review (`/gsd-secure-phase`) of the LMS threat model closes with no open threats.
  4. The UI review (`/gsd-ui-review`), UAT (`/gsd-verify-work`) and the milestone audit (`/gsd-audit-milestone --ws lms`) pass.

**Scope** (`PHASES.md` § Phase 9, as written): Playwright journeys (a Student completes homework, takes a test and sees a released mark; a Tutor AI-assists and publishes; cross-application isolation), the axe sweep, the LMS performance baseline (Phase 8 method), the security review (`gsd-secure-phase`), the UI review, UAT (`gsd-verify-work`) and the milestone audit.

**Standing gate**: applies (D-21), and the full gate, including the CSRM Phase 8 performance spec, is the milestone's final exit evidence for the audit.
**Phase-specific additions** (RUNBOOK.md, "Step 3"): `/gsd-secure-phase`, `/gsd-ui-review`, `/gsd-audit-milestone --ws lms`. Optionally, REA parity capture: record the running EdBright journeys (`capture_browser_scenario`) and compare them with IdamBox LMS (`compare_web_captures`) as UAT evidence (D-08). It is not a v1 requirement (DEP-02 in v2).
**Plans**: 0 plans — not yet planned; `PHASES.md` estimate about 8

## Progress

**Execution Order:**
1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9, with Phases 3 and 4 allowed to run alongside Phase 2 once Phase 1 has landed (D-22). Decimal insertions run between their surrounding integers.

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Platform authorization and the go/no-go gate | 21/21 | Complete | 2026-10-22 |
| 2. Shared platform packages and the job runner | 18/18 | Complete | 2026-10-25 |
| 3. LMS domain model | 17/17 | Complete | 2026-11-06 |
| 4. LMS endpoints and the OpenAPI contract | 17/17 | Complete | 2026-11-09 |
| 5. `apps/lms` shell | 7/7 | Complete | 2026-11-12 |
| 6. Student journeys | 15/15 | Complete | 2026-11-13 |
| 7. Tutor journeys and AI marking | 17/17 | Executed; operator UAT deferred | - |
| 8. Enrolment, exam links and admin authoring | 10/11 | In progress; 08-11 (phase exit) remains | - |
| 9. Hardening and UAT | 0/TBD | Not started | - |

## Backlog (not in this milestone)

From `docs/migration/lms/PHASES.md`, "Backlog"; tracked as v2 requirements in `.planning/workstreams/lms/REQUIREMENTS.md`.

- ETL of EdBright data and re-linking identities to Keycloak (D-07). MIG-01, MIG-02.
- Keycloak impersonation with an audit trail (D-17). ADM-01.
- Tutor web authoring to replace the Strapi admin pages (D-18). ADM-02.
- An LMS administrator role (D-26). ADM-03.
- Dockerfiles, Terraform and deployment. DEP-01.

---
*Roadmap created: 2026-10-20 from `docs/migration/lms/PHASES.md`*
