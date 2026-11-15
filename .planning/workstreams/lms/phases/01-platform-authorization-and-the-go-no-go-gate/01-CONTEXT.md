# Phase 1: Platform authorization and the go/no-go gate - Context

**Gathered:** 2026-10-20
**Status:** Ready for planning; execution approvals remain pending
**Workstream:** lms
**Decision method:** Non-interactive, as requested. Where a choice remained, select the behavior most consistent with the migration brief, ADR 0007, shared-workstream rules and AGENTS.md. Each choice below includes its reason. No D-01..D-30 decision is reopened.

<domain>
## Phase Boundary

Deliver PLAT-01..PLAT-10 and only the ten steps of Phase 1 in `docs/migration/lms/PHASES.md`: benchmark first, confirm schema-sync behavior, normalize application flags, extend Role, scope and cache grants, split the authorization policy, support multiple audiences, scope effective access, and remeasure. The outcome is application isolation with unchanged CSRM behavior and no CSRM performance-budget breach.

No LMS feature work starts before Phase 1 lands. The approximately ten plans are an estimate; the planner can group work while preserving the mandatory stops below. Packages, job runner, production LMS content types, Student/Tutor seeding, LMS record scope and LMS journeys remain in their assigned later phases.
</domain>

<decisions>
## Implementation Decisions

### Execution order and approvals

- **P1-01 — Benchmark-only plan 1.** Plan `01-01` builds and tests the benchmark harness, measures the existing implementation, writes `docs/performance/lms-go-no-go.md`, and ends at a go/no-go decision checkpoint. It does not implement platform flags, authorization refactors, production schema changes or acceptance of ADR 0007. Reason: D-01 requires evidence before committing to the migration.
- **P1-02 — Explicit GO.** Every plan numbered 2 or later depends on the operator recording GO in that report. Missing, pending, ambiguous or NO-GO decisions block continuation. A report generator leaves the decision pending; a passing benchmark and the brief's conditional GO do not supply operator approval. Record the measured revision, conditions, decision date and operator attribution so approval belongs to identifiable evidence. Reason: the requested execution boundary must survive scheduling or unattended continuation.
- **P1-03 — Separate contract checkpoint.** Batch every Phase 1 content-type and shared-contract gap record into one approval checkpoint before plan 2's schema work. GO is not contract approval. Write the records before the checkpoint; only after recorded approval change schemas or the shared contract. This context and non-interactive selection do not approve either gate. Reason: shared backend changes affect other applications.
- **P1-04 — Unattended checkpoint behavior.** Future execution stops at either pending checkpoint and records what is needed to resume; it never chooses an approval by default. Non-interactive defaults here authorize context capture only. Reason: the operator expressly reserved GO and contract approvals.

### Benchmark isolation and comparable evidence

- **P1-05 — Synthetic state is disposable.** Generate 50 extra content types, 500 FunctionAPIs and a user with roles in two applications at runtime in a git-ignored, run-isolated location inside this repository, or in a disposable backend copy there. Never commit the generated content types under `apps/backend/src/api`, and never alter committed CSRM/IAM schemas to construct benchmark fixtures. Keep normal databases and seeds untouched. Commit the reusable harness, round-trip counter and report generator under `apps/backend/scripts/` or a comparable maintained location, with tests for their logic. Reason: synthetic scale is an experiment, not the production LMS domain.
- **P1-06 — Both catalogue conditions, before and after.** Measure without and with the synthetic catalogue in plan 1; repeat the same pair in step 10 after the implementation. Record boot time, admin build time, memory, `loadEffectiveGrants` p50/p95, and p50/p95 for the same three CSRM API calls. Record units and memory definition, runtime/database versions, host characteristics, flags, fixture sizes, sample counts, warm-up, percentile calculation, revision and commands. Preserve raw samples in isolated output and summarize results in the report. Reason: catalogue cost and implementation improvement must be distinguishable.
- **P1-07 — Count actual database round trips per loader invocation.** Instrument executed database queries attributable to each `loadEffectiveGrants` call, including nested population, source-service checks and any generation validation it performs. Do not count document-service method calls as database round trips or quote the brief's estimated 8–10 as a measurement. Keep setup, seeding and unrelated HTTP work outside the count. Prove counter attribution and cleanup with tests; distinguish overlapping invocations. Reason: Phase 1 step 10 explicitly requires fewer round trips per call.
- **P1-08 — Cold and warm paths stay separate.** Record cold/miss, warm/hit and repeated calls within one request separately, with query counts as well as latency. Include any mandatory generation read in warm-path costs, and disclose identity/revocation database work outside the loader separately. Step 10 compares equivalent workloads with plan 1 and demonstrates fewer grant-loading round trips per call; mixing cold and warm samples must not manufacture an improvement. Reason: cache effectiveness cannot weaken revocation checks or hide its database cost.
- **P1-09 — Three representative reads.** Prefer the existing effective-access read, the Requestor's own-request list, and an analyst Risk Register read. Resolve their exact operations, actors and seeded fixtures against the current route definitions and shared specification during research, then freeze them in the harness for all comparisons. Assert authorized, populated successful responses before timing them. Reason: this samples direct grant projection, birthright access and explicit-role access without introducing writes or changing fixtures between conditions.
- **P1-10 — Web performance remains unchanged.** Re-run `apps/csrm/e2e/performance.spec.ts` as-is, using its established production-build runtime and budgets from `docs/performance/phase-08-baseline.md`. The orchestrator runs it on a quiet machine with no competing benchmark, build or test jobs. Do not weaken budgets, alter sample rules or replace the spec with a lighter measurement. Reason: CSRM's existing method is the standing regression gate.
- **P1-11 — Honest pending results.** Missing measurements, failed runs or a busy host are recorded as incomplete; they are never converted into GO or fabricated figures. Boot/build/memory tradeoffs are reported for operator judgment; do not invent numeric budgets for those metrics. A web budget breach blocks completion. Reason: the brief accepts some startup cost but makes runtime regression a hard gate.

### Shared contracts and schema safety

- **P1-12 — Gap records precede changes.** Use `lms-` prefixed records in `docs/contract-gaps/`, each naming at least `csrm` and `lms`, and also identifying IAM dependencies wherever affected. The batch covers `Role.application`, `Role.birthright`, one birthright per application, Requestor migration, `grantsGeneration` persistence wherever stored, and the application-aware effective-access contract. Research must inventory any other required shared schema/contract changes before the same checkpoint; do not defer a known gap until after schema work. Reason: Role and identity records are shared, and the generation counter may itself need a model change.
- **P1-13 — JDL accompanies approved schema work.** Extend the authoritative `docs/references/idambox-datamodel.jdl` for Role and any approved persistent generation state, and update `docs/references/specification.json` for effective-access query behavior. Gap records describe the proposed changes and migration before approval; approval precedes schema implementation. Preserve terminology rather than creating competing identity or grant entities. Reason: D-03 and the project guide require domain and contract alignment.
- **P1-14 — Preserve existing grants during migration.** Assign Requestor to `csrm` with `birthright: true`; map existing roles using their authoritative catalogues, not guessed names. Audit IAM provisioning, SCIM and service-principal paths before assigning application ownership to non-CSRM roles. Make migration/seed changes idempotent and reject multiple birthright roles for one application, including updates and application reassignment. Reason: an application-scoping change must not erase existing provisioning authority or widen human access.
- **P1-15 — Probe schema sync in disposable state.** After GO, confirm the installed Strapi 5.51 behavior with a throwaway content type/table and disposable database, documenting actual table/data outcomes in ADR 0007 notes. Never unregister a committed CSRM/IAM type against a shared or normal development database. Regardless of the observation, D-02 remains fixed: application flags do not unregister production content types. Accept ADR 0007 only when Phase 1 evidence and gates support completion. Reason: investigation must not turn a suspected destructive behavior into production data loss or silently reopen a fixed decision.

### Flags, grants and revocation

- **P1-16 — Compatible flag normalization.** Use `IDAMBOX_APP_CSRM_ENABLED` and `IDAMBOX_APP_LMS_ENABLED` through `global::idambox-app-enabled` with `{ application }`. Prefer the new CSRM flag when explicitly configured; fall back to the deprecated `csrmAppIsEnabled` alias when it is absent. LMS defaults off. Unknown applications are refused. Document/test conflicting flag values and keep the legacy CSRM policy usable during migration. Reason: existing CSRM environments must keep working while a single explicit convention takes precedence.
- **P1-17 — Gates cover behavior, not registration.** Flags gate routes, seeding, workers and grant loading. Existing and future production content types remain registered when disabled. `IDAMBOX_SEED_LMS` stays separate from route enablement. Reason: D-02 protects stored data and prevents a disabled application from acquiring access through an unguarded code path.
- **P1-18 — Scope before population.** `loadEffectiveGrants(strapi, identity, applicationSlug)` loads the active user's explicit roles for that application and that application's birthright role, with populated Functions constrained to the matching `application.slug`. A disabled or unknown application yields no usable grants. Preserve the registered-source-service exclusion from human birthright grants. Reason: filtering an already-populated global catalogue does not remove the scalability cost, and service identities must not become people.
- **P1-19 — Cache contract stays fixed.** Use an in-process bounded LRU keyed by `(userDocumentId, applicationSlug)`, 60 s TTL, and request-local memoisation. Invalidate locally on Role, Function, FunctionApi and IdamBox User role/status changes, including relation edits and deletion. Keep caches isolated between backend instances and test runs. Other nodes may observe ordinary grant edits within the TTL. Reason: this is ADR 0007's accepted consistency boundary.
- **P1-20 — Disable revokes across nodes immediately.** Persist and bump `grantsGeneration` with account disable; each node checks authoritative generation/account state before admitting a protected request even on a cache hit. A cache hit or request memo must never bypass this check. Test two independent cache instances against the same persistent state, including a disable racing an in-flight load; stale work must not repopulate valid grants after revocation. Refuse access if authoritative revocation validation fails. Research chooses the transactional storage mechanism and includes it in the approval batch. Reason: the TTL exception is for ordinary grant edits, never account disable.

### Policy split, audiences and effective access

- **P1-21 — Preserve the complete CSRM policy.** `global::idambox-function-api` handles `{ application, operation }` grants and application binding; `csrm-record-scope` retains ownership, collection scope, release rules, human-only restrictions, service-identity restrictions and underlying-read requirements. Both layers are enforced server-side. Preserve the existing authorization matrix unchanged as the regression oracle; add separate application-isolation and cache tests. Reason: a structural split must not reduce CSRM protections or broaden service-principal access.
- **P1-22 — Bind application to verified identity.** Accept configured audiences through `KEYCLOAK_TOKEN_CLIENT_IDS`, map verified `azp` through an explicit client-to-application mapping, and reject unknown, missing or mismatched authorized parties and cross-application calls. Do not derive authorization from a caller-supplied query alone. Retain single-client configuration compatibility where safe and test precedence/validation. Add confidential `idambox-lms` in the existing development realm with `basic` scope and audience mapper. Reason: sharing a realm does not authorize a token to call another application.
- **P1-23 — Effective access stays backward compatible.** Add `?application=lms`; omission continues to select `csrm` with the existing response shape and ordering. Validate the query, refuse unknown/disabled applications and reject a requested application inconsistent with the authenticated client. Return only the selected application's Functions and operations. Update the existing shared contract and verify the CSRM typed client with `api:check`; do not create a frontend API facade. Reason: the existing CSRM caller must continue to work without leaking cross-application capabilities.
- **Contract mismatch to include in the approval batch:** the currently served route is `/api/v1/me/access` (`GET:/api/v1/me/access`), and its controller rejects every query key. The migration inputs name `current_user/effective_access?application=lms`. Preserve the existing URL and no-query CSRM behavior. Research must reconcile the additive application-aware route and query with the shared specification and describe the intended public URL in the gap record before approval; do not silently rename the current endpoint. Reason: the migration's logical operation name differs from the implemented HTTP boundary.
- **P1-24 — No running identity service needed for tests.** Keep Keycloak flags false in committed defaults. Use existing development identities and local test fixtures for multi-client claims, invalid audiences and application binding; tests run without Keycloak. A test-local configuration may exercise verification without changing defaults. Reason: Phase 1 must be reproducible without a live identity deployment.

### Verification and working constraints

- **P1-25 — Standing gate in every plan.** Each plan's verification explicitly includes the standing gate from `docs/migration/lms/PHASES.md`: `pnpm --dir apps/backend test` including the CSRM authorization matrix; unchanged CSRM typecheck, unit and E2E tests; unchanged Phase 8 performance spec whenever shared backend code is touched; approved records for content-type/shared-contract changes. Use `pnpm --dir apps/csrm typecheck`, `pnpm --dir apps/csrm test`, and `pnpm --dir apps/csrm test:e2e` with the repository's documented runtime. Where a plan does not touch shared code, the runbook permits CSRM E2E once per phase; state which evidence satisfies it. Do not treat a planned command as a passed check.
- **P1-26 — Shared baseline before execution.** Confirm the initial standing-gate baseline, integrate the latest shared backend changes through the existing repository workflow, and rerun the plan check against them before execution. Do not silently merge nested Git history or switch branches. Reason: all application workstreams share `apps/backend`.
- **P1-27 — Portable, repository-only work.** Use repository-relative paths and `$LMS_SOURCE` only as a read-only source locator. Write only inside this repository; never copy source secrets, `.env*`, `node_modules` or Git history. No checkout paths or working-branch names in planning text. Preserve D-30's reservation of input-file commits to the developer. Commit messages and committed text must contain no references to automated assistance or its tools, models or vendors, and no `Co-Authored-By` trailers.

### Implementation discretion

Research/planning can choose the harness's exact isolated layout, sample counts, LRU capacity, request memo mechanism, database instrumentation and generation storage once the tradeoffs and tests are explicit. These choices may not change the fixed TTL, revocation guarantee, metrics, approval boundaries, standing gate or phase scope. No new dependency without a concrete reason. Conflicts with D-01..D-30 must be flagged rather than resolved silently.
</decisions>

<canonical_refs>
## Canonical References

Read these before planning or implementation:

- `AGENTS.md` — engineering and authorization rules.
- `CONTEXT.md` — shared domain glossary.
- `.planning/PROJECT.md` — GSD Workstreams, shared backend and portable planning rules.
- `.planning/workstreams/lms/PROJECT.md` — milestone boundary and shared constraints.
- `.planning/workstreams/lms/REQUIREMENTS.md` — PLAT-01..PLAT-10.
- `.planning/workstreams/lms/ROADMAP.md` — Phase 1 scope, dependencies and standing gate.
- `.planning/workstreams/lms/STATE.md` — current phase and checkpoint concerns.
- `docs/migration/lms/MIGRATION-BRIEF.md` — fixed D-01..D-30; Phase 1 primarily D-01..D-06 and D-21.
- `docs/migration/lms/PHASES.md` — standing gate and all ten Phase 1 steps.
- `docs/migration/lms/RUNBOOK.md` — baseline, Phase 1 stop and verification cadence.
- `docs/migration/lms/SOURCE-INVENTORY.md` — source targets and dispositions.
- `docs/migration/lms/CONTENT-TYPE-MAP.md` — fixed target terminology and later-phase model boundaries.
- `docs/migration/lms/source-codebase/ARCHITECTURE.md` — source architecture; guidance, not the target design.
- `docs/migration/lms/source-codebase/INTEGRATIONS.md` — source integration boundaries.
- `docs/adr/0007-app-scoped-grants-and-grant-cache.md` — fixed authorization/cache decision; currently Proposed.
- `docs/adr/0004-strapi-verifies-keycloak-access-tokens.md` — existing OIDC setup and token verification boundary.
- `docs/references/idambox-datamodel.jdl` — authoritative shared terminology and Role definition.
- `docs/references/specification.json` — existing effective-access and CSRM operations contract.
- `docs/references/idambox-csrm-role-function-api-catalogue.json` — existing CSRM grants.
- `docs/contract-gaps/iam-identity-model-and-leaver-sync.md` — precedent and identity compatibility concerns.
- `docs/performance/phase-08-baseline.md` — established web method and budgets.
- `apps/csrm/e2e/performance.spec.ts` — unchanged web measurement to rerun.
</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets

- `apps/backend/src/policies/csrm-authorization.ts`: exported loader and grant helpers plus the record/release/service restrictions. The current loader fetches the user's full nested role tree, checks source-service registration, and selects Requestor by name. Instrument this behavior before refactoring.
- `apps/backend/src/api/csrm-current-user/services/effective-access.ts`: existing projection, sorting, grant checks and loader call. Keep its CSRM semantics while adding application selection.
- `apps/backend/src/api/csrm-current-user/controllers/access.ts` and `apps/backend/src/api/csrm-current-user/routes/access.ts`: existing HTTP boundary for effective access.
- `apps/backend/src/api/csrm-current-user/operations.ts`: confirms the served access operation is `GET:/api/v1/me/access`; reconcile this with the migration input's effective-access name at the contract checkpoint.
- `apps/backend/src/policies/csrm-app-enabled.ts` and `apps/backend/src/csrm/config.ts`: existing route gate and legacy environment flag.
- `apps/backend/src/keycloak/token-verification-config.ts` and `apps/backend/src/keycloak/access-token-verifier.ts`: existing single-client configuration and token verification; extend these boundaries.
- `apps/backend/tests/authorization-matrix.integration.test.ts`, `apps/backend/tests/fixtures/authorization-matrix.ts`, and the existing identity tests: regression evidence and fixtures for isolated tests.
- `apps/backend/scripts/`: existing maintained script location; backend uses strict TypeScript compilation and the `node:test` harness.

### Established Patterns and Integration Points

- Role currently has `name`, `description`, `functions` and `idamboxUsers`, without application/birthright fields. Function already relates to Application. Inspect seed catalogues, IAM lifecycle registration and provisioning before extending Role ownership.
- `apps/backend/src/api/role/content-types/role/schema.json` and `apps/backend/src/api/idambox-user/content-types/idambox-user/schema.json` are shared schemas behind the contract checkpoint.
- `apps/backend/tests/helpers/fake-keycloak-server.ts` supports isolated verification fixtures; no live service is required.
- Existing source maps and a read-only source schema spot-check were used; source code is not copied in Phase 1. Inventory names constrain later work, not the disposable benchmark catalogue.
</code_context>

<specifics>
## Planning Handoff

Plan 1 produces the benchmark report and stops. Plan 2 cannot run without operator GO, and its schema work cannot start until the entire Phase 1 gap batch is approved. State both dependencies explicitly in plan metadata and execution instructions; a wave dependency alone is insufficient to represent approval.

Discussion has not run benchmarks, verified schema-sync behavior, approved contracts, recorded GO, or accepted ADR 0007. Those remain execution work. No feature or security requirement was relaxed to enable unattended context capture.
</specifics>

<deferred>
## Deferred Ideas

No new scope added. Production LMS schemas/catalogue and Student/Tutor fixtures stay in Phase 3; `lms-record-scope` and LMS endpoints stay in Phases 3/4. Shared web packages and the job runner stay in Phase 2. Existing milestone exclusions remain fixed.
</deferred>
