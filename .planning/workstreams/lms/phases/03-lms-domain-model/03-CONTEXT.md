# Phase 3: LMS domain model - Context

**Gathered:** 2026-11-04
**Workstream:** lms
**Status:** Ready for planning; contract approval is not supplied
**Decision method:** Explicitly requested non-interactive discussion. All choices below are defaults resolved from the authoritative references, not new operator approvals. D-01..D-30 remain fixed.

<domain>
## Phase Boundary

Deliver DOM-01..DOM-10 and all ten Phase 3 items in `docs/migration/lms/PHASES.md`: approved JDL additions, the complete LMS schema/component surface, catalogue and reference seeds, development people, record scope, query-backed PostgreSQL indexes and thin lifecycle adapters over `src/lms/` services. Phase 1 and Phase 2 completion and dated amendments supersede historical pending wording. ADR 0010 remains Proposed until implementation evidence supports acceptance.

Do not implement Phase 4 HTTP operations or change `specification.json` in this phase. No LMS frontend, marking worker, public enrolment approval workflow, exam-link redemption or admin authoring UI is delivered here. Persistent fields needed by those later phases are specified now. No source-data ETL.
</domain>

<decisions>
## Implementation Decisions

### Complete approval batch first

- **P3-01 — Plan 03-01 prepares proposals only and ends at an operator checkpoint.** Prepare the whole Phase 3 batch under `docs/contract-gaps/` with `lms-` prefixes, its approval record and verifier. No production schema, component, JDL, specification, seed, policy or bootstrap implementation in 03-01. Reason: one reviewable batch must precede the shared-backend transition, following Phases 1/2.
- **P3-02 — Enumerate the complete surface.** Cover the JDL merge, every `lms-*` type, both components, identity/profile relations, catalogue, reference/KP seeds, development people and fixed subjects, `lms-record-scope`, index bootstrap, lifecycle services and registration. Every record names `csrm` and `lms`; name `iam` where shared identity/provisioning is affected. Specify exact paths, attributes, ownership, constraints, defaults, privacy, compatibility, migration/restart/rollback and tests. Reason: indirect shared effects also require review.
- **P3-03 — Approval is digest-bound and fail-closed.** Follow the existing batch verifier/manifest precedent: canonical file coverage, SHA-256 record and control/plan digests, reviewed revision/tree, attributable operator/date/decision and whole-batch approval. Provide pending and approved verification modes, negative tests for missing records, partial approval, drift, path escapes and material amendments. Keep approval pending until independently supplied. Every downstream plan checks approved evidence before its first mutation; changed or uncovered surface returns to the checkpoint. Reason: wave ordering alone cannot enforce approval.
- **P3-04 — Planning stops before execution.** This session writes planning artifacts only, does not prepare the actual 03-01 batch, execute a plan, commit, push, switch branches, reset, rewrite history or call remote services. Source reads through `$LMS_SOURCE` are allowed; all writes stay inside this repository. Never copy source dependencies, environment files or Git history. Planning paths remain portable and files contain no attribution to automated assistance. Reason: explicit session limits override workflow defaults.

### Model fidelity and compatibility

- **P3-05 — Reconcile fields before proposing the batch.** Produce a source-to-target attribute/relation disposition matrix from source schemas, components and lifecycle consumers. Preserve target names from CONTENT-TYPE-MAP and draft JDL; record justified retained, renamed, replaced and dropped fields. Document gaps instead of silently discarding source behavior. Merge only LMS additions: do not overwrite the already implemented Role, grants-generation or IdamBoxJob definitions with stale platform draft sections. Reason: the draft is a terminology starting point, not an exact current shared model.
- **P3-06 — Separate class relations.** Use `lms-class.students` and `.tutors` as separate many-to-many relations to IdamBox User; no membership entity or history subsystem. Use the 1:1 learner profile for learner details, without an identity clone or role enum. Drop source credential/provider ids and passwordSet; account status and subjects remain platform-owned. Reason: DOM-02 and the draft already choose separate relations; v1 needs no membership history.
- **P3-07 — Registration stays unconditional; exposure stays closed.** All LMS types remain registered when LMS is disabled, with `lms_` tables and draft/publish disabled unless a reviewed necessity is recorded. Do not generate public/core CRUD routes as scaffolding. No permissions or API tokens bypass the generic grant gate. Any eventual HTTP consumer must compose application enablement, verified client binding, FunctionAPI and record scope. Reason: D-02 prevents schema-sync loss and Phase 4 owns endpoints.
- **P3-08 — Components and custom field are explicit dependencies.** Include `lms.rubric-tier`, `lms.test-option`, private upload relations and the question/passage rich-text storage in the batch. Reconcile the source math-markdown registration requirement against the existing backend before schema boot; use the smallest storage-compatible registration needed now and leave authoring/import UI and package expansion in their assigned phases. Flag any necessary deviation before implementation. Reason: referencing an unregistered custom field would make the model unbootable.
- **P3-09 — Lifecycle adapters remain thin.** Inventory all source lifecycle/document middleware behavior; retain applicable validation, required/effective relations, consistency and domain transformations in tested `src/lms/` services. Drop identity synchronizers and remote side effects; defer endpoint workflows, queue dispatch, grading and video provider operations to their phases. Specify transaction/concurrency protections where uniqueness or ownership depends on them. Reason: a bulk source copy would reintroduce obsolete authentication and infrastructure.

### Seeds and people

- **P3-10 — Idempotent app-owned catalogue seed.** Behind exact `IDAMBOX_SEED_LMS=true`, seed/reconcile Application `lms`, Student birthright, explicit Tutor, 15 Functions and 38 FunctionAPIs from the draft catalogue. Preserve operation spelling pending Phase 4 reconciliation and do not grant Student all Tutor operations. Resolve by stable keys, preserve existing CSRM/IAM grants and avoid duplicates on repeat boot. With the flag off, the LMS seed writes nothing; an existing Application from the core seed is not deleted. Reason: core seeding already knows the application and application grants must stay independent.
- **P3-11 — Curated reference/KP data only.** Port reference and KP catalogue inputs with deterministic keys, explicit provenance and relation ordering; tests prove clean seed, repeat seed and seed-off behavior. Do not bring source database snapshots or migration history. Reason: D-07 starts data empty with reference data only.
- **P3-12 — Fixed development identities, isolated fixtures.** Specify two Students in different classes, one Tutor assigned to one class and one Tutor/Security Analyst person, with deterministic distinct subjects matching the development realm. Add no administrator role and no explicit Student grants where birthright suffices. Scope people/class fixtures to development/test in addition to LMS seeding; keep tracked remote provisioning and verification switches off, use existing identity-write invariants and never call a live realm during tests. Record any realm fixture changes in the batch. Reason: D-27 proves isolation without modifying existing CSRM test actors or leaking development people to production.

### Record scope and release boundary

- **P3-13 — Grant admission and scope remain separate.** Implement `lms-record-scope` over trusted admitted LMS identity/grants, with active-user/application checks and operation-specific allowlists. Deny missing identity, malformed identifiers, unknown scope/operation and unbound records; never trust client owner/class fields. Student access derives from enrolment and ownership; Tutor access derives from explicit Tutor capability plus class assignment, not the Student birthright. Reason: roles do not convey access to every class.
- **P3-14 — Scope both collections and individual records.** Establish reusable server-side filters, relation traversal and response projection for class/module/content, profiles, submissions, tests/answers and practice records. Validate consistency along ownership/class/test parent chains, audience restrictions and member-only zoom links. Admin-only enrolment/event/settings records get no human content access by default. Tests cover two Students, linked/unlinked Tutors, dual-role person, no enrolment, anonymous, inactive and cross-application identities, forged owners and cross-class parent links. Reason: filtering one detail read cannot secure list, nested or mutation paths.
- **P3-15 — Release uses explicit safe projection.** Students never receive unpublished `ai*`, `tutor*`, `finalScore` or job internals, including nested populated data; published content exposes only reviewed release fields. Tutor visibility is still class-scoped. Treat Strapi's reserved publishedAt separately from business release state: specify a safe persisted release timestamp mapping in the batch. Keep answer keys, option correctness and attempt answers out of pre-submit Student projections. No path in this phase may publish marks or redeem an exam token. Reason: source client-side hiding is inadequate and generic privacy flags cannot implement conditional release.

### Indexes, evidence and completion

- **P3-16 — Query-backed PostgreSQL indexes only.** Inventory source ensure-indexes entries against retained queries, name each retained index's exact table/columns/query and uniqueness reason, and drop obsolete identity/vendor/migration indexes. Use one idempotent PostgreSQL-only bootstrap, tested for first/second boot and skipped without SQL on SQLite. Read Strapi metadata for physical relation tables rather than guessing names. Do not confuse optional query indexes with cross-engine identity/required uniqueness invariants. Reason: D-24 forbids porting all 43 migrations or speculative indexes.
- **P3-17 — Standing gate belongs in every plan.** Explicitly include backend `pnpm --dir apps/backend test` including unchanged CSRM authorization matrix, CSRM `typecheck`, `test`, `test:e2e` and `api:check`, plus unchanged Phase 8 performance spec whenever shared backend code changes and approved gap evidence for contracts. Plan 03-01 may run existing baseline gates but marks approval-dependent implementation proofs blocked, not passed. Use existing runtime/evidence procedures and quiet-host performance measurement without weakening budgets. Reason: D-21 is per-plan, not merely a final reminder.
- **P3-18 — Measure actual model impact.** Final verification boots all real LMS types with flag on/off, tests seed idempotency/isolation and both database behaviors, reruns Phase 8, and remeasures the disclosed Phase 1 base my_requests latency using the frozen harness and comparable conditions. Report observations without inventing limits or waiving regression. Accept ADR 0010 only with DOM evidence and standing gates. No requirements are marked implemented by planning. Reason: ADR 0007 explicitly reserves the real-type latency remeasurement for Phase 3.
- **P3-19 — Refresh shared baseline before implementation.** Reconcile other workstreams' current backend changes through the existing repository workflow and rerun the plan check before future execution; do not fetch or merge during this planning session. Preserve existing identity invariants, one-user-bearer strategy and platform jobs. Reason: Phase 2 precedent and shared-backend rules remain binding.

### Implementation discretion

Exact internal module boundaries, fixture keys, index names and test filenames may be chosen during research/planning, with concrete coverage in the approval batch. No new dependency without a concrete reason. New persistent fields or changes to fixed D-01..D-30 require explicit flagging and renewed approval, never silent inference.
</decisions>

<canonical_refs>
## Canonical References

- `AGENTS.md`; `CONTEXT.md`; `.planning/PROJECT.md` — engineering, domain and shared-workstream rules.
- `.planning/workstreams/lms/PROJECT.md`; `.planning/workstreams/lms/REQUIREMENTS.md`; `.planning/workstreams/lms/ROADMAP.md`; `.planning/workstreams/lms/STATE.md` — Phase 3 scope, DOM-01..10, prior completion.
- `docs/migration/lms/MIGRATION-BRIEF.md`; `docs/migration/lms/PHASES.md`; `docs/migration/lms/RUNBOOK.md` — fixed decisions, standing gate and execution boundaries.
- `docs/migration/lms/SOURCE-INVENTORY.md`; `docs/migration/lms/CONTENT-TYPE-MAP.md`; `docs/migration/lms/lms-datamodel.draft.jdl`; `docs/migration/lms/idambox-lms-role-function-api-catalogue.draft.json` — dispositions, terminology and catalogue.
- `docs/adr/0002-keycloak-provisioning-blocks-the-user-write.md` — identity write guarantees and dated amendments govern.
- `docs/adr/0004-strapi-verifies-keycloak-access-tokens.md`; `docs/adr/0007-app-scoped-grants-and-grant-cache.md`; `docs/adr/0008-platform-job-runner-instead-of-pg-boss.md`; `docs/adr/0009-swappable-design-tokens.md`; `docs/adr/0010-lms-identity-on-idambox-user-and-keycloak.md` — apply current accepted amendments; 0010 acceptance remains execution work.
- `docs/references/idambox-datamodel.jdl`; `docs/references/specification.json`; `docs/references/idambox-csrm-role-function-api-catalogue.json` — preserve existing shared contracts.
- `docs/contract-gaps/lms-platform-packages-approval.md`; `scripts/lms/verify-phase2-contract-batch.mjs`; `docs/contract-gaps/lms-platform-authorization-approval.md` — digest-bound approval precedent.
- `.planning/workstreams/lms/phases/01-platform-authorization-and-the-go-no-go-gate/01-CONTEXT.md`; `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-CONTEXT.md` — carried-forward decisions and amendments.
- `docs/performance/phase-08-baseline.md`; `docs/performance/lms-go-no-go.md`; `apps/csrm/e2e/performance.spec.ts` — unchanged performance method, disclosed latency and budgets.
</canonical_refs>

<code_context>
## Existing Code Insights

- `apps/backend/src/index.ts`: register/boot seams, unconditional identity/job invariants before seeds, administration-boot guard and existing worker registration.
- `apps/backend/src/bootstrap/seed-core-data.ts`: core seed already knows Application lms; preserve this independent behavior when proving LMS seed-off.
- `apps/backend/src/bootstrap/seed-csrm-data.ts`: catalogue/people seed pattern; existing CSRM identities must retain their fixtures and grants.
- `apps/backend/src/policies/csrm-record-scope.ts`; `apps/backend/src/platform/effective-grants.ts`: trusted request admission and grant/scope composition to reuse without changing CSRM semantics.
- `apps/backend/src/api/idambox-job/content-types/idambox-job/schema.json`: current approved platform job model; draft platform block is stale and must not replace it.
- `apps/backend/src/iam/identity/`: identity-write/subject/generation invariants apply to development people too.
- Source class schema uses mixed lmsUsers membership; target separate students/tutors relations are an intentional reviewed replacement.
- Backend uses strict compilation and node:test via `apps/backend/tests/tsconfig.json`; test commands must compile changed source and tests and fail if expected tests are missing.
</code_context>

<specifics>
## Planning Handoff

03-01 is a preparation/checkpoint plan only. All later plans explicitly require the whole-batch approved verifier before mutations. Approval is not granted by unattended planning or by an existing phase's acceptance. This session stops after research, pattern mapping, planning and a passing independent plan check. All artifacts remain uncommitted.
</specifics>

<deferred>
## Deferred Ideas

Phase 4 HTTP operations/specification and authorization matrix expansion; Phase 5 shell; Phase 7 marking worker and publish workflow; Phase 8 enrolment approval, exam redemption and authoring UI; source-data ETL and additional roles remain outside Phase 3. No new scope added.
</deferred>

