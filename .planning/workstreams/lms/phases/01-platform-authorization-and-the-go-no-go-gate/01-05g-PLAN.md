---
phase: "01-platform-authorization-and-the-go-no-go-gate"
plan: "05g"
type: "execute"
wave: 11
depends_on:
  - "01-05f"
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
  - "apps/backend/src/platform/register-role-invariants.ts"
  - "apps/backend/src/bootstrap/migrate-application-roles.ts"
  - "apps/backend/tests/lms-role-migration.integration.test.ts"
  - "apps/backend/tests/helpers/lms-platform-migration-runtime.ts"
  - "apps/backend/src/iam/identity/register-identity-writes.ts"
  - "apps/backend/src/iam/identity/source-principal.ts"
  - "apps/backend/src/iam/identity/write-context.ts"
  - "apps/backend/src/iam/scim/source-context.ts"
must_haves:
  truths:
    - "P1-14: preserve CSRM/IAM access and existing record identities through approved migration staging."
  artifacts:
    - path: "apps/backend/src/platform/register-role-invariants.ts"
      provides: "Step 4: prepare transaction invariants and disposable ownership migration"
    - path: "apps/backend/src/bootstrap/migrate-application-roles.ts"
      provides: "Step 4: prepare transaction invariants and disposable ownership migration"
    - path: "apps/backend/tests/lms-role-migration.integration.test.ts"
      provides: "Step 4: prepare transaction invariants and disposable ownership migration"
    - path: "apps/backend/tests/helpers/lms-platform-migration-runtime.ts"
      provides: "Step 4: prepare transaction invariants and disposable ownership migration"
    - path: "apps/backend/src/iam/identity/register-identity-writes.ts"
      provides: "Step 4: prepare transaction invariants and disposable ownership migration"
    - path: "apps/backend/src/iam/identity/source-principal.ts"
      provides: "Step 4: prepare transaction invariants and disposable ownership migration"
    - path: "apps/backend/src/iam/identity/write-context.ts"
      provides: "Step 4: prepare transaction invariants and disposable ownership migration"
    - path: "apps/backend/src/iam/scim/source-context.ts"
      provides: "Step 4: prepare transaction invariants and disposable ownership migration"
  key_links:
    - from: "apps/backend/tests/helpers/lms-platform-migration-runtime.ts"
      to: "apps/backend/src/platform/register-role-invariants.ts"
      via: "exact candidate schema in disposable runtime"
    - from: "apps/backend/src/iam/identity/register-identity-writes.ts"
      to: "apps/backend/src/platform/register-role-invariants.ts"
      via: "existing transaction, schema-aware preparation with no active-schema bypass"
    - from: "apps/backend/src/bootstrap/migrate-application-roles.ts"
      to: "apps/backend/src/platform/register-role-invariants.ts"
      via: "all-or-nothing migration under prepared database guarantees"
---

<objective>
Step 4: prepare transaction invariants and disposable ownership migration.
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
  <name>Implement unregistered invariant and migration modules with disposable-runtime tests</name>
  <files>apps/backend/src/platform/register-role-invariants.ts; apps/backend/src/bootstrap/migrate-application-roles.ts; apps/backend/tests/lms-role-migration.integration.test.ts; apps/backend/tests/helpers/lms-platform-migration-runtime.ts; apps/backend/src/iam/identity/register-identity-writes.ts; apps/backend/src/iam/identity/source-principal.ts; apps/backend/src/iam/identity/write-context.ts; apps/backend/src/iam/scim/source-context.ts</files>
  <read_first>01-CONTEXT.md; 01-RESEARCH.md; 01-RUNBOOK.md; docs/contract-gaps/lms-platform-authorization-approval.md; referenced approved records; apps/backend/src/platform/register-role-invariants.ts; apps/backend/src/bootstrap/migrate-application-roles.ts; apps/backend/tests/lms-role-migration.integration.test.ts; apps/backend/tests/helpers/lms-platform-migration-runtime.ts; apps/backend/src/iam/identity/register-identity-writes.ts; apps/backend/src/iam/identity/source-principal.ts; apps/backend/src/iam/identity/write-context.ts; apps/backend/src/iam/scim/source-context.ts</read_first>
  <action>Implement the exact records 1-5/8 invariants in register-role-invariants.ts and ownership/generation
migration in migrate-application-roles.ts, without production registration or schema activation yet.
The test runtime helper overlays the exact approved additive schema only in its disposable copy,
using the existing Strapi harness pattern; assert its schema matches the record field definitions.
Never write an overlay into production src/api. Test real SQLite and disposable PostgreSQL when
available, not only mocks. All new modules are side-effect-free until explicitly invoked.
Inside the existing identity-write transaction lock affected Applications in sorted documentId order
before deciding reads (PostgreSQL FOR UPDATE; SQLite write lock). Enforce one owner, same-application
Role Functions (also Function moves), referenced-Application deletion refusal, iam birthright refusal,
server-derived birthright key (owner documentId or NULL), caller-key rejection and stable refusal codes.
Discover physical names from Strapi metadata; ensure unique slug/key/role-join indexes and consistency,
failing boot for duplicates, missing indexes or key drift. No winner selection on bad persisted state.
Plan ownership read-only against exact catalogue-name keys/persisted Function.application; every
record 4 ambiguity, early LMS role, missing owner or conflict blocks all writes. One outer transaction
writes non-birthrights first (IAM service role first), Requestor last; post-check exact ids, members,
Function links and service/outbox bindings. Backfill birthright NULL false and generation NULL zero
through Document Service with migration-only authority for exactly NULL -> zero; assert none remain.
In register-identity-writes.ts prepare server-owned grantsGeneration handling: absent create defaults
zero, supplied create must be zero, and update input may only equal its stored value; reject other
caller values across admin/Content Manager/SCIM/internal writes. Migration authority permits only
NULL -> zero, changes no provisioned field and never calls Keycloak. The disable bump comes in 01-07.
In the four IAM files prepare owner and non-birthright validation at the existing transaction boundary.
Before approved Role attributes are registered, preserve existing legacy schema behavior. Once both
attributes exist, enforce owner iam/birthright false without any environment/caller bypass; a partial
schema registration fails closed. Prepare the conditional Role/Function/Application call from register-identity-writes.ts into the
invariant module INSIDE its existing transaction; it is inactive while production Role fields are
absent, and activates automatically when the complete approved schema registers in 01-05h.
No independent middleware or boot invariant is registered on the legacy production schema.
Tests cover pre-activation legacy behavior and activated disposable schema: required/default/NULL,
relation connect/disconnect/set, mixed Functions/reassignment/delete, key forgery/toggle/conflict,
indexes/drift, all migration blocks/rollback/no-op, exact membership/link preservation, unchanged SCIM
and source authority, generation input protection and no Keycloak call for backfill. Implement guarded
migration-only ownership repair for the initial IAM role before validating other migrated roles; no
request can use it. Production activation in 01-05h must run these prepared modules unchanged.</action>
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
Write 01-05g-SUMMARY.md here with commands actually run, evidence paths, revision,
remaining gates and deviations. A pending checkpoint is a pause, not plan completion.
</output>
