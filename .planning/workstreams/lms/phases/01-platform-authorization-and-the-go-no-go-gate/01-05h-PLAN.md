---
phase: "01-platform-authorization-and-the-go-no-go-gate"
plan: "05h"
type: "execute"
wave: 12
depends_on:
  - "01-05g"
go_dependency: "required: explicit GO in docs/performance/lms-go-no-go.md"
contract_approval_dependency: "required: approved complete 01-02 batch manifest"
autonomous: true
requirements:
  - "PLAT-04"
  - "PLAT-06"
decisions:
  - "P1-13"
  - "P1-14"
  - "P1-20"
files_modified:
  - "apps/backend/src/api/role/content-types/role/schema.json"
  - "apps/backend/src/api/idambox-user/content-types/idambox-user/schema.json"
  - "apps/backend/types/generated/contentTypes.d.ts"
  - "docs/references/idambox-datamodel.jdl"
  - "apps/backend/src/bootstrap/seed-csrm-data.ts"
  - "apps/backend/src/index.ts"
  - "apps/backend/tests/lms-role-migration.integration.test.ts"
  - "docs/adr/0007-app-scoped-grants-and-grant-cache.md"
must_haves:
  truths:
    - "P1-14: preserve CSRM/IAM access and existing record identities through approved migration staging."
  artifacts:
    - path: "apps/backend/src/api/role/content-types/role/schema.json"
      provides: "Step 4: atomically activate approved schemas, migration and guards"
    - path: "apps/backend/src/api/idambox-user/content-types/idambox-user/schema.json"
      provides: "Step 4: atomically activate approved schemas, migration and guards"
    - path: "apps/backend/types/generated/contentTypes.d.ts"
      provides: "Step 4: atomically activate approved schemas, migration and guards"
    - path: "docs/references/idambox-datamodel.jdl"
      provides: "Step 4: atomically activate approved schemas, migration and guards"
    - path: "apps/backend/src/bootstrap/seed-csrm-data.ts"
      provides: "Step 4: atomically activate approved schemas, migration and guards"
    - path: "apps/backend/src/index.ts"
      provides: "Step 4: atomically activate approved schemas, migration and guards"
    - path: "apps/backend/tests/lms-role-migration.integration.test.ts"
      provides: "Step 4: atomically activate approved schemas, migration and guards"
    - path: "docs/adr/0007-app-scoped-grants-and-grant-cache.md"
      provides: "Step 4: atomically activate approved schemas, migration and guards"
  key_links:
    - from: "apps/backend/src/index.ts"
      to: "apps/backend/src/bootstrap/migrate-application-roles.ts"
      via: "atomic startup after indexes and before seeds"
    - from: "apps/backend/src/bootstrap/seed-csrm-data.ts"
      to: "apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json"
      via: "approved metadata consumed under active invariants"
---

<objective>
Step 4: atomically activate approved schemas, migration and guards.
Preparation changes preserve the currently active schema/guards. Activation is coordinated;
no required schema ships without its migration and guards. No partial rollout.
</objective>

<execution_context>
@.planning/workstreams/lms/phases/01-platform-authorization-and-the-go-no-go-gate/01-RUNBOOK.md
</execution_context>

<context>
@.planning/workstreams/lms/phases/01-platform-authorization-and-the-go-no-go-gate/01-CONTEXT.md
@.planning/workstreams/lms/phases/01-platform-authorization-and-the-go-no-go-gate/01-RESEARCH.md
@.planning/workstreams/lms/phases/01-platform-authorization-and-the-go-no-go-gate/01-RUNBOOK.md
@docs/migration/lms/MIGRATION-BRIEF.md
@docs/migration/lms/PHASES.md
@docs/adr/0007-app-scoped-grants-and-grant-cache.md

Execution preflight: read AGENTS.md, .planning/PROJECT.md, this workstream's PROJECT.md,
01-CONTEXT.md (P1-01..P1-27), 01-RESEARCH.md and 01-RUNBOOK.md. D-01..D-30 remain binding.
Run from the repository root. Any git diff --check HEAD here intentionally checks uncommitted formatting only; behavioral verification comes from the named tests and recorded measurements. Confirm the initial standing-gate baseline and integration
of the latest shared backend through the existing repository workflow; rerun plan review
against that revision before executing. Do not switch branches or merge nested history.
Write only inside this repository. $LMS_SOURCE is read-only. Do not copy secrets, .env*,
node_modules or Git history. Do not commit migration inputs reserved by D-30. Use
purpose-based commit messages without provenance annotations or attribution trailers.
No LMS features, production LMS types, Student/Tutor seeds, packages or job runner here.

Before any task, require explicit, attributable GO tied to the baseline evidence revision; PENDING, missing, ambiguous or NO-GO blocks this entire plan. Also require approval of every record in the 01-02 batch at its reviewed revision. GO alone is insufficient. Stop if either approval is absent or invalidated.

Approval and baseline preconditions (before every task and before every shared edit):
- Operator vanbui recorded explicit GO on 2026-10-21 in docs/performance/lms-go-no-go.md,
  tied to measured revision d50b7dd39a476e0000e327e5b9d820fcdca5cc8f and evidence digest
  96e0d30f5f75541ccffa8e6327b000d6a52b203ec21c546e84813639cc9e8e83. Revalidate its conditions.
- The manifest's Decision block records APPROVE by vanbui on 2026-10-21 for the whole
  ten-record batch at d523e97455545a2dcd64ed6b5eb23ab9d7b2540f. Its historical Pending
  header and the records' proposal headers do not replace that attributable decision.
  Approval is conditional on complete implementation coverage in these revised plans.
- Recompute SHA-256 of all ten records' committed bytes at the reviewed revision AND HEAD
  using git show and compare all ten with the manifest table before ANY shared edit.
  Also reject uncommitted record changes (git diff HEAD -- docs/contract-gaps/). Hash bytes
  directly, without shell text/line-ending conversion. Missing/mismatched digest or drift
  invalidating a record stops execution for review/re-approval; never edit a record here.
  Recheck affected shared-file baseline drift against the manifest's evidence revision.
- GO condition 4 is an independent blocking precondition for 01-03 onward: require a green
  full Step 0 CSRM E2E baseline on a quiet, awake host, with revision/command/exit/evidence
  recorded in 01-STEP0-BASELINE.md and covering the integrated application revision.
  The current record says condition 4 is not met. Historical failures or 'no new failures'
  do not satisfy it. This plan revision supplies no execution pass or waiver.

</context>

<tasks>
<task type="auto">
  <name>Activate approved fields and prepared boot/transaction boundary</name>
  <files>apps/backend/src/api/role/content-types/role/schema.json; apps/backend/src/api/idambox-user/content-types/idambox-user/schema.json; apps/backend/types/generated/contentTypes.d.ts; docs/references/idambox-datamodel.jdl; apps/backend/src/bootstrap/seed-csrm-data.ts; apps/backend/src/index.ts; apps/backend/tests/lms-role-migration.integration.test.ts; docs/adr/0007-app-scoped-grants-and-grant-cache.md</files>
  <read_first>01-CONTEXT.md; 01-RESEARCH.md; 01-RUNBOOK.md; docs/contract-gaps/lms-platform-authorization-approval.md; referenced approved records; apps/backend/src/api/role/content-types/role/schema.json; apps/backend/src/api/idambox-user/content-types/idambox-user/schema.json; apps/backend/types/generated/contentTypes.d.ts; docs/references/idambox-datamodel.jdl; apps/backend/src/bootstrap/seed-csrm-data.ts; apps/backend/src/index.ts; apps/backend/tests/lms-role-migration.integration.test.ts; docs/adr/0007-app-scoped-grants-and-grant-cache.md</read_first>
  <action>Require all prepared modules, schema-aware IAM guards and fixtures from preceding family plans.
Apply records 1/2/3/5 exactly: one-way required Role.application manyToOne; required birthright default
false; private unique birthrightApplicationKey maxLength 24; private required integer grantsGeneration
default 0/min 0. Application schema stays unchanged. Regenerate backend types via Strapi. JDL adds
Role.birthright and owner relation with business-rule comments, and IdamBoxUser.grantsGeneration;
private derived key stays outside JDL. Do not reconcile pre-existing IAM model drift.
The prepared 01-05g conditional call already wires the Role invariant into registerIdentityWrites'
existing one-transaction boundary; the complete registered schema activates it automatically.
Do not edit the four IAM files again here or add a separate public setting. In index.ts activate startup guarantees and migrations in exact order:
schema sync -> existing IAM invariants -> canonical slug migration -> slug/key/relation database
invariants -> Role ownership migration -> generation NULL backfill/assertion -> seeds -> workers/routes.
Always run invariant/migration work including administration mode and seeds off. Consume the approved
catalogue metadata in seed-csrm-data.ts: create owner/birthright, verify existing owner never reassign,
CATALOGUE_ROLE_APPLICATION_CONFLICT or CATALOGUE_ROLE_BIRTHRIGHT_CONFLICT on disagreement.
Do not ship schema activation without these prepared IAM guards, transaction invariants and boot
migration. Ownership source checks remain enforced after migration, including registered services.
Extend lms-role-migration.integration.test.ts to assert production schema equals tested overlay and
actual normal-boot behavior; run all prepared migration cases, idempotence, exact memberships/Function
links, generation default/backfill and unchanged IAM suites. Add implementation notes to ADR 0007,
leaving Proposed. Physical PostgreSQL evidence and birthright races are the separate 01-05i gate;
no rollout/PLAT-04/01-11 acceptance until it passes. No Student/Tutor seed or production LMS types.</action>
  <verify><automated>pnpm --dir apps/backend test</automated><fails_when>Nonzero exit, failed named assertion, unapproved diff, or missing required evidence. A PostgreSQL SKIP is missing dialect evidence.</fails_when></verify>
  <acceptance_criteria>All named checks pass at this plan's entry/exit revisions; no incomplete activation is released.</acceptance_criteria>
  <done>All named checks pass at this plan's entry/exit revisions; no incomplete activation is released.</done>
</task>
</tasks>

<verification>

Standing gate (D-21, P1-25): record actual revision, command, exit status and evidence:
- pnpm --dir apps/backend test (includes the unchanged CSRM authorization matrix).
- pnpm --dir apps/csrm typecheck
- pnpm --dir apps/csrm test
- pnpm --dir apps/csrm test:e2e
- Orchestrator, quiet machine, sequentially after all other jobs stop:
  pnpm --filter @csrm/web test:e2e --project=desktop e2e/performance.spec.ts
  Use the unchanged production-build runtime in apps/csrm/playwright.config.ts and
  docs/performance/phase-08-baseline.md; retain its five-sample rules and budgets.
  Copy apps/csrm/.tmp/performance/baseline-desktop.json into the run evidence before
  another run overwrites it. A breach blocks completion. Never weaken the spec.
- Shared content-type/config/contract changes require the exact approved 01-02 batch;
  compare current record revisions with the approval manifest before any such edit.
For documentation-only work the once-per-phase CSRM E2E evidence may be reused if
its measured revision still covers the application code; record that revision explicitly.
Shared backend edits require fresh performance evidence. Planned commands are not passes.
Missing or busy-host measurements remain incomplete and block the relevant exit.


</verification>

<success_criteria>
All must_haves are demonstrated by recorded evidence. All assigned tests and standing
gates pass unchanged. Checkpoints are satisfied by attributable records, never by a
passing test or this planning run. Completion does not waive downstream approvals.
</success_criteria>

<output>
Write 01-05h-SUMMARY.md here with commands actually run, evidence paths, revision,
remaining gates and deviations. A pending checkpoint is a pause, not plan completion.
</output>
