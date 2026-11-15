---
phase: "01-platform-authorization-and-the-go-no-go-gate"
plan: "05i"
type: "execute"
wave: 13
depends_on:
  - "01-05h"
go_dependency: "required: explicit GO in docs/performance/lms-go-no-go.md"
contract_approval_dependency: "required: approved complete 01-02 batch manifest"
autonomous: true
requirements:
  - "PLAT-04"
  - "PLAT-06"
decisions:
  - "P1-14"
files_modified:
  - "apps/backend/tests/lms-birthright-postgres.integration.test.ts"
  - "apps/backend/tests/helpers/lms-birthright-postgres-gate.ts"
must_haves:
  truths:
    - "P1-14: preserve CSRM/IAM access and existing record identities through approved migration staging."
  artifacts:
    - path: "apps/backend/tests/lms-birthright-postgres.integration.test.ts"
      provides: "Step 4: prove PostgreSQL birthright concurrency with explicit availability"
    - path: "apps/backend/tests/helpers/lms-birthright-postgres-gate.ts"
      provides: "Step 4: prove PostgreSQL birthright concurrency with explicit availability"
  key_links:
    - from: "apps/backend/tests/lms-birthright-postgres.integration.test.ts"
      to: "apps/backend/tests/helpers/lms-birthright-postgres-gate.ts"
      via: "discoverable conditional real PostgreSQL concurrency proof"
---

<objective>
Step 4: prove PostgreSQL birthright concurrency with explicit availability.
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
  <name>Add the PostgreSQL concurrency gate with explicit availability semantics</name>
  <files>apps/backend/tests/lms-birthright-postgres.integration.test.ts; apps/backend/tests/helpers/lms-birthright-postgres-gate.ts</files>
  <read_first>01-CONTEXT.md; 01-RESEARCH.md; 01-RUNBOOK.md; docs/contract-gaps/lms-platform-authorization-approval.md; the referenced approved records; apps/backend/tests/lms-birthright-postgres.integration.test.ts; apps/backend/tests/helpers/lms-birthright-postgres-gate.ts; apps/backend/tests/lms-role-migration.integration.test.ts</read_first>
  <action>Follow the existing IAM production-dialect gate pattern (read-only references:
tests/helpers/iam-postgres-gate.ts, iam-gate-harness.ts and iam-process-runner.ts). Implement new
LMS-specific helpers rather than changing IAM's gate or configuration. The *.integration.test.ts
entry is discovered by the ordinary backend suite and also supports the targeted command below.
Use the idp compose dedicated service iam_pg_gate in docker/docker-compose.yaml (profile iam-pg-gate),
127.0.0.1:15432, using existing IAM_PG_GATE_* configuration from the operator environment; never
log credentials, change compose, start/pull containers automatically or use midpoint_data/production DBs.
If IAM_PG_GATE_* is absent, inspect the existing local idp compose iam_pg_gate service
and its configured local credentials without printing or committing them; if it is running,
use that existing configuration and execute the gate automatically. Do not skip an available
dedicated service merely because the variables were not inherited.
With no PostgreSQL configured/reachable and no running dedicated service, report an explicit node:test SKIP with a sanitized reason,
exit cleanly and record missing PostgreSQL evidence. With partial/unsafe config, authentication error,
wrong database identity, or a configured reachable server failing the gate, fail; never mask these as SKIP.
When the dedicated service is available, automatically run with two independent Strapi connections
(or processes) over a newly named disposable database; prove distinct PostgreSQL backend pids and
matching database, bound lifetime/deadline, and tear down only its own database/connections.
Race two different Roles creating birthright true for one Application, then reassignment against
creation. Exactly one commits; the loser is IDAMBOX_ROLE_BIRTHRIGHT_CONFLICT; rollback leaves one
correct key/relation. Verify physical indexes, duplicate-preseed boot refusal and consistency drift
on fresh and restarted state. No SQLite-only surrogate, Promise timing inference or mocked unique index.
Run record 1/2/4/5 migration cases on the same dialect, preserving exact membership and Function links.
Unit-level availability cases in lms-birthright-postgres.integration.test.ts exercise no-server SKIP,
reachable execution and unsafe-config rejection without requiring live PostgreSQL.
A local SKIP is clean test behavior, but PostgreSQL success is still required before rollout,
PLAT-04 acceptance and 01-11 ADR acceptance. Do not complete this gate from SQLite evidence.</action>
  <verify><automated>pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false; node --test --test-concurrency=1 --test-timeout=600000 apps/backend/.tmp/tests-dist/tests/lms-birthright-postgres.integration.test.js</automated><fails_when>Any command exits nonzero, any named assertion fails, or required evidence is missing. An explicit PostgreSQL SKIP is incomplete dialect evidence, never a concurrency pass.</fails_when></verify>
  <acceptance_criteria>Absent PostgreSQL is explicitly SKIP; available idp compose PostgreSQL executes both races and all assertions. PostgreSQL PASS evidence is required before rollout and Phase 1 acceptance.</acceptance_criteria>
  <done>Absent PostgreSQL is explicitly SKIP; available idp compose PostgreSQL executes both races and all assertions. PostgreSQL PASS evidence is required before rollout and Phase 1 acceptance.</done>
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
Write 01-05i-SUMMARY.md here with commands actually run, evidence paths, revision,
remaining gates and deviations. A pending checkpoint is a pause, not plan completion.
</output>
